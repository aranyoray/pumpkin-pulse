// PulseEngine — the on-device pulse skeleton, Swift edition.
//
// Same design as the web engine: sample an ordinary camera, extract a pulse
// trace from skin colour, and refuse to report a final rate until the signal
// is clean. Everything runs on-device. No backend, no storage, no upload.
//
// Capture pipeline (deterministic and testable):
//   raw sensor frame
//     → CIImage oriented .leftMirrored (front-camera portrait, mirrored)
//     → rendered into a portrait CVPixelBuffer (the "stage")
//     → Vision face/hand detection on the stage with .up orientation
//     → detected ROI mapped 1:1 into stage pixels and sampled for green.
// The preview uses the same orientation, so the ROI overlay lines up exactly.

import Accelerate
import AVFoundation
import Combine
import CoreImage
import CoreVideo
import UIKit
import Vision

// MARK: - Tuning (mirrors the web engine's gates)

enum PulseTuning {
    static let estimateGate = 0.25
    static let finalGate = 0.6
    static let windowSeconds = 8.5
}

struct PulseReading {
    var estimate: Int?          // approximate, shown as ≈
    var bpm: Int?               // final, quality-gated
    var quality: Double = 0     // 0…1
    var beat: Int = 0           // increments once per detected beat
    var present: Bool = false   // face or hand in frame
    var roi: CGRect?            // normalized, top-left origin, portrait stage
    var filtered: [Double] = [] // recent band-passed trace for charts
    var exposure: Double = 0    // 0…1 scene brightness
}

// MARK: - Camera

final class CameraManager: NSObject, ObservableObject {
    let session = AVCaptureSession()
    private let output = AVCaptureVideoDataOutput()
    private let sessionQueue = DispatchQueue(label: "camera.session")
    private let videoQueue = DispatchQueue(label: "camera.video")
    private let ciContext = CIContext()
    private var configured = false
    private var pool: CVPixelBufferPool?
    private var poolWidth = 0
    private var poolHeight = 0

    /// Frames arrive already normalized to a mirrored portrait stage.
    var onFrame: ((CVPixelBuffer, CMTime) -> Void)?
    @Published var authorized = false
    @Published var running = false

    func start() {
        switch AVCaptureDevice.authorizationStatus(for: .video) {
        case .authorized:
            DispatchQueue.main.async { self.authorized = true }
            configureAndRun()
        case .notDetermined:
            AVCaptureDevice.requestAccess(for: .video) { [weak self] granted in
                DispatchQueue.main.async {
                    self?.authorized = granted
                    if granted { self?.configureAndRun() }
                }
            }
        default:
            DispatchQueue.main.async { self.authorized = false }
        }
    }

    func stop() {
        sessionQueue.async {
            self.session.stopRunning()
            DispatchQueue.main.async { self.running = false }
        }
    }

    private func configureAndRun() {
        sessionQueue.async { [weak self] in
            guard let self else { return }
            if !self.configured {
                self.session.beginConfiguration()
                self.session.sessionPreset = .vga640x480
                if let device = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .front),
                   let input = try? AVCaptureDeviceInput(device: device),
                   self.session.canAddInput(input) {
                    self.session.addInput(input)
                    try? device.lockForConfiguration()
                    device.activeVideoMinFrameDuration = CMTime(value: 1, timescale: 30)
                    device.activeVideoMaxFrameDuration = CMTime(value: 1, timescale: 30)
                    device.unlockForConfiguration()
                }
                self.output.alwaysDiscardsLateVideoFrames = true
                self.output.videoSettings = [
                    kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
                ]
                self.output.setSampleBufferDelegate(self, queue: self.videoQueue)
                if self.session.canAddOutput(self.output) {
                    self.session.addOutput(self.output)
                }
                self.session.commitConfiguration()
                self.configured = true
            }
            self.session.startRunning()
            DispatchQueue.main.async { self.running = true }
        }
    }

    /// Rotate + mirror the raw sensor frame into an upright portrait stage.
    /// Verified: Vision on this stage with .up returns the same coordinates as
    /// Vision on the raw frame with .leftMirrored.
    func normalize(_ raw: CVPixelBuffer) -> CVPixelBuffer? {
        let image = CIImage(cvPixelBuffer: raw)
            .oriented(forExifOrientation: Int32(CGImagePropertyOrientation.leftMirrored.rawValue))
        let extent = image.extent
        guard extent.width > 0, extent.height > 0 else { return nil }

        let width = Int(extent.width)
        let height = Int(extent.height)
        if pool == nil || poolWidth != width || poolHeight != height {
            let attributes: [String: Any] = [
                kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
                kCVPixelBufferWidthKey as String: width,
                kCVPixelBufferHeightKey as String: height,
                kCVPixelBufferIOSurfacePropertiesKey as String: [String: Any](),
            ]
            var newPool: CVPixelBufferPool?
            CVPixelBufferPoolCreate(nil, nil, attributes as CFDictionary, &newPool)
            pool = newPool
            poolWidth = width
            poolHeight = height
        }
        guard let pool else { return nil }

        var output: CVPixelBuffer?
        CVPixelBufferPoolCreatePixelBuffer(nil, pool, &output)
        guard let output else { return nil }

        let translated = image.transformed(
            by: CGAffineTransform(translationX: -extent.origin.x, y: -extent.origin.y)
        )
        ciContext.render(translated, to: output)
        return output
    }
}

extension CameraManager: AVCaptureVideoDataOutputSampleBufferDelegate {
    func captureOutput(
        _ output: AVCaptureOutput,
        didOutput sampleBuffer: CMSampleBuffer,
        from connection: AVCaptureConnection
    ) {
        guard let raw = CMSampleBufferGetImageBuffer(sampleBuffer),
              let stage = normalize(raw) else { return }
        onFrame?(stage, CMSampleBufferGetPresentationTimeStamp(sampleBuffer))
    }
}

// MARK: - ROI detection (Vision)

struct Detection {
    let visionRect: CGRect // normalized, bottom-left origin, stage space
    let isHand: Bool
}

final class RoiDetector {
    private let preferHand: Bool

    init(preferHand: Bool) {
        self.preferHand = preferHand
    }

    func detect(in stage: CVPixelBuffer) -> Detection? {
        let faceRequest = VNDetectFaceRectanglesRequest()
        let handRequest = VNDetectHumanHandPoseRequest()
        handRequest.maximumHandCount = 1
        let handler = VNImageRequestHandler(cvPixelBuffer: stage, orientation: .up, options: [:])
        try? handler.perform([faceRequest, handRequest])

        var handRect: CGRect?
        if let hand = handRequest.results?.first,
           let points = try? hand.recognizedPoints(.all) {
            let usable = points.values.filter { $0.confidence > 0.3 }
            if usable.count >= 3 {
                let xs = usable.map { $0.location.x }
                let ys = usable.map { $0.location.y }
                let box = CGRect(
                    x: xs.min()!, y: ys.min()!,
                    width: xs.max()! - xs.min()!, height: ys.max()! - ys.min()!
                )
                if box.width > 0.06 {
                    handRect = box.insetBy(dx: -box.width * 0.12, dy: -box.height * 0.12)
                }
            }
        }

        var faceRect: CGRect?
        if let face = faceRequest.results?.first {
            let box = face.boundingBox
            faceRect = box.insetBy(dx: box.width * 0.14, dy: box.height * 0.18)
        }

        let chosen: CGRect?
        let isHand: Bool
        if preferHand {
            chosen = handRect ?? faceRect
            isHand = handRect != nil
        } else {
            chosen = faceRect ?? handRect
            isHand = faceRect == nil
        }
        guard let rect = chosen else { return nil }
        return Detection(visionRect: Self.clamped(rect), isHand: isHand)
    }

    private static func clamped(_ rect: CGRect) -> CGRect {
        let x = max(0, min(1, rect.minX))
        let y = max(0, min(1, rect.minY))
        let maxX = max(0, min(1, rect.maxX))
        let maxY = max(0, min(1, rect.maxY))
        return CGRect(x: x, y: y, width: max(0.02, maxX - x), height: max(0.02, maxY - y))
    }
}

// MARK: - DSP (pure functions, unit-tested)

struct Biquad {
    var b0, b1, b2, a1, a2: Double
    var z1 = 0.0
    var z2 = 0.0

    mutating func process(_ x: Double) -> Double {
        let y = b0 * x + z1
        z1 = b1 * x - a1 * y + z2
        z2 = b2 * x - a2 * y
        return y
    }

    static func lowpass(f0: Double, fs: Double, q: Double = 0.707) -> Biquad {
        let w = 2 * Double.pi * f0 / fs
        let c = cos(w)
        let alpha = sin(w) / (2 * q)
        let a0 = 1 + alpha
        return Biquad(
            b0: (1 - c) / 2 / a0, b1: (1 - c) / a0, b2: (1 - c) / 2 / a0,
            a1: -2 * c / a0, a2: (1 - alpha) / a0
        )
    }

    static func highpass(f0: Double, fs: Double, q: Double = 0.707) -> Biquad {
        let w = 2 * Double.pi * f0 / fs
        let c = cos(w)
        let alpha = sin(w) / (2 * q)
        let a0 = 1 + alpha
        return Biquad(
            b0: (1 + c) / 2 / a0, b1: -(1 + c) / a0, b2: (1 + c) / 2 / a0,
            a1: -2 * c / a0, a2: (1 - alpha) / a0
        )
    }
}

enum PulseDSP {
    /// Spectral pulse estimate: Hann window, zero-padded FFT, dominant peak in
    /// the 0.75–3.5 Hz band, parabolic interpolation, peak-prominence quality.
    static func analyze(window: [Double], fs: Double) -> (bpm: Double, quality: Double)? {
        let n = window.count
        guard n > 64, fs > 5 else { return nil }

        let mean = window.reduce(0, +) / Double(n)
        var hann = [Double](repeating: 0, count: n)
        vDSP_hann_windowD(&hann, vDSP_Length(n), Int32(vDSP_HANN_NORM))
        var centered = [Double](repeating: 0, count: n)
        for i in 0..<n { centered[i] = (window[i] - mean) * hann[i] }

        let fftN = 1024
        var padded = [Double](repeating: 0, count: fftN)
        for i in 0..<min(n, fftN) { padded[i] = centered[i] }

        let log2n = vDSP_Length(log2(Double(fftN)))
        guard let setup = vDSP_create_fftsetupD(log2n, FFTRadix(kFFTRadix2)) else { return nil }
        defer { vDSP_destroy_fftsetupD(setup) }

        var real = [Double](repeating: 0, count: fftN / 2)
        var imag = [Double](repeating: 0, count: fftN / 2)
        var mags = [Double](repeating: 0, count: fftN / 2)
        real.withUnsafeMutableBufferPointer { realPtr in
            imag.withUnsafeMutableBufferPointer { imagPtr in
                var split = DSPDoubleSplitComplex(
                    realp: realPtr.baseAddress!, imagp: imagPtr.baseAddress!
                )
                padded.withUnsafeBufferPointer { ptr in
                    ptr.baseAddress!.withMemoryRebound(to: DSPDoubleComplex.self, capacity: fftN) { complexPtr in
                        vDSP_ctozD(complexPtr, 2, &split, 1, vDSP_Length(fftN / 2))
                    }
                }
                vDSP_fft_zripD(setup, &split, 1, log2n, FFTDirection(FFT_FORWARD))
                mags.withUnsafeMutableBufferPointer { magPtr in
                    vDSP_zvmagsD(&split, 1, magPtr.baseAddress!, 1, vDSP_Length(fftN / 2))
                }
            }
        }

        let binHz = fs / Double(fftN)
        let lo = max(1, Int(0.75 / binHz))
        let hi = min(mags.count - 2, Int(3.5 / binHz))
        guard lo < hi else { return nil }

        var peak = lo
        var peakVal = -1.0
        for i in lo...hi where mags[i] > peakVal {
            peakVal = mags[i]
            peak = i
        }

        let m0 = mags[peak - 1], m1 = mags[peak], m2 = mags[peak + 1]
        let denom = m0 - 2 * m1 + m2
        let delta = denom == 0 ? 0 : 0.5 * (m0 - m2) / denom
        let freq = (Double(peak) + delta) * binHz

        var bandPower = 0.0
        for i in lo...hi { bandPower += mags[i] }
        let ratio = bandPower > 0 ? (m0 + m1 + m2) / bandPower : 0
        let quality = max(0, min(1, (ratio - 0.12) / 0.5))

        return (freq * 60, quality)
    }
}

// MARK: - Engine

final class PulseEngine: ObservableObject {
    @Published private(set) var reading = PulseReading()

    let camera = CameraManager()
    private let preferHand: Bool
    private let queue = DispatchQueue(label: "pulse.engine")
    private let detector: RoiDetector

    private var times: [Double] = []
    private var greens: [Double] = []
    private var filtered: [Double] = []
    private var lowpass = Biquad.lowpass(f0: 3.5, fs: 30)
    private var highpass = Biquad.highpass(f0: 0.75, fs: 30)
    private var currentFs = 30.0

    private var present = false
    private var presentSince = 0.0
    private var lastPresentAt = 0.0
    private var currentROI: CGRect? // Vision space, bottom-left origin
    private var lastDetection = Date.distantPast
    private var lastQuality = 0.0
    private var lastExposure = 0.0

    private var beatCount = 0
    private var lastBeatAt = 0.0
    private var envelope = 0.0

    private var timer: DispatchSourceTimer?

    init(preferHand: Bool) {
        self.preferHand = preferHand
        self.detector = RoiDetector(preferHand: preferHand)
    }

    func start() {
        camera.onFrame = { [weak self] buffer, time in
            self?.handle(buffer: buffer, at: CMTimeGetSeconds(time))
        }
        camera.start()
        let source = DispatchSource.makeTimerSource(queue: queue)
        source.schedule(deadline: .now() + 0.5, repeating: 0.25)
        source.setEventHandler { [weak self] in self?.analyze() }
        source.resume()
        timer = source
    }

    func stop() {
        camera.stop()
        timer?.cancel()
        timer = nil
    }

    private func handle(buffer: CVPixelBuffer, at now: Double) {
        queue.async {
            if Date().timeIntervalSince(self.lastDetection) > 0.15 {
                self.lastDetection = Date()
                if let detection = self.detector.detect(in: buffer) {
                    if !self.present { self.presentSince = now }
                    self.present = true
                    self.lastPresentAt = now
                    self.currentROI = detection.visionRect
                } else if now - self.lastPresentAt > 0.8 {
                    self.present = false
                    self.currentROI = nil
                }
            }
            self.processSample(buffer: buffer, at: now)
        }
    }

    private func processSample(buffer: CVPixelBuffer, at now: Double) {
        let sample: (green: Double, exposure: Double)?
        if let roi = currentROI {
            sample = Self.sample(buffer: buffer, visionRect: roi)
        } else {
            sample = Self.sampleCentre(buffer: buffer)
        }
        guard let sample else { return }

        times.append(now)
        greens.append(sample.green)
        lastExposure = sample.exposure

        let value = highpass.process(lowpass.process(sample.green))
        filtered.append(value)

        envelope = max(envelope * 0.985, abs(value))
        if present, lastQuality > 0.35, envelope > 0.0002,
           value > 0.45 * envelope, now - lastBeatAt > 0.35 {
            lastBeatAt = now
            beatCount += 1
        }

        let cutoff = now - 15
        while let first = times.first, first < cutoff {
            times.removeFirst()
            greens.removeFirst()
            if !filtered.isEmpty { filtered.removeFirst() }
        }
    }

    @discardableResult
    private func analyze() -> PulseReading {
        guard times.count > 60, let first = times.first, let last = times.last, last - first > 5 else {
            let early = PulseReading(beat: beatCount, present: present)
            publish(early)
            return early
        }
        let fs = Double(times.count - 1) / (last - first)
        if abs(fs - currentFs) / currentFs > 0.1 {
            currentFs = fs
            lowpass = Biquad.lowpass(f0: 3.5, fs: fs)
            highpass = Biquad.highpass(f0: 0.75, fs: fs)
        }

        var next = PulseReading()
        next.present = present
        next.beat = beatCount
        next.exposure = lastExposure
        next.filtered = Array(filtered.suffix(Int(4 * currentFs)))
        if present, let roi = currentROI {
            next.roi = CGRect(
                x: roi.minX,
                y: 1 - roi.maxY,
                width: roi.width,
                height: roi.height
            )
        }

        let windowCount = min(filtered.count, Int(PulseTuning.windowSeconds * currentFs))
        let window = Array(filtered.suffix(windowCount))
        if let result = PulseDSP.analyze(window: window, fs: currentFs) {
            next.quality = present ? result.quality : result.quality * 0.4
            lastQuality = next.quality
            if present, result.quality > PulseTuning.estimateGate {
                next.estimate = Int(result.bpm.rounded())
            }
            if present, result.quality > PulseTuning.finalGate, last - presentSince > 2.0 {
                next.bpm = Int(result.bpm.rounded())
            }
        }
        publish(next)
        return next
    }

    private func publish(_ next: PulseReading) {
        DispatchQueue.main.async { [weak self] in
            self?.reading = next
        }
    }

    // MARK: Sampling

    /// Vision rect (normalized, bottom-left) → stage pixel rect (top-left).
    static func pixelRect(fromVisionNormalized rect: CGRect, width: Int, height: Int) -> CGRect {
        CGRect(
            x: rect.minX * Double(width),
            y: (1 - rect.maxY) * Double(height),
            width: rect.width * Double(width),
            height: rect.height * Double(height)
        )
    }

    static func sample(buffer: CVPixelBuffer, visionRect: CGRect) -> (green: Double, exposure: Double)? {
        let width = CVPixelBufferGetWidth(buffer)
        let height = CVPixelBufferGetHeight(buffer)
        let rect = pixelRect(fromVisionNormalized: visionRect, width: width, height: height)
        return sample(buffer: buffer, pixelRect: rect)
    }

    static func sampleCentre(buffer: CVPixelBuffer) -> (green: Double, exposure: Double)? {
        let width = CVPixelBufferGetWidth(buffer)
        let height = CVPixelBufferGetHeight(buffer)
        let rect = CGRect(
            x: Double(width) / 4, y: Double(height) / 4,
            width: Double(width) / 2, height: Double(height) / 2
        )
        return sample(buffer: buffer, pixelRect: rect)
    }

    static func sample(buffer: CVPixelBuffer, pixelRect: CGRect) -> (green: Double, exposure: Double)? {
        CVPixelBufferLockBaseAddress(buffer, .readOnly)
        defer { CVPixelBufferUnlockBaseAddress(buffer, .readOnly) }
        guard let base = CVPixelBufferGetBaseAddress(buffer) else { return nil }

        let width = CVPixelBufferGetWidth(buffer)
        let height = CVPixelBufferGetHeight(buffer)
        let stride = CVPixelBufferGetBytesPerRow(buffer)
        let ptr = base.assumingMemoryBound(to: UInt8.self)

        let x0 = max(0, Int(pixelRect.minX))
        let y0 = max(0, Int(pixelRect.minY))
        let x1 = min(width, Int(pixelRect.maxX))
        let y1 = min(height, Int(pixelRect.maxY))
        guard x1 > x0, y1 > y0 else { return nil }

        var greenSum = 0.0, lumaSum = 0.0, count = 0.0
        var y = y0
        while y < y1 {
            var x = x0
            while x < x1 {
                let offset = y * stride + x * 4
                let b = Double(ptr[offset])
                let g = Double(ptr[offset + 1])
                let r = Double(ptr[offset + 2])
                greenSum += g / 255
                lumaSum += (0.299 * r + 0.587 * g + 0.114 * b) / 255
                count += 1
                x += 3
            }
            y += 3
        }
        guard count > 0 else { return nil }
        return (greenSum / count, lumaSum / count)
    }
}

// MARK: - Test hooks (internal, used by unit tests)

extension PulseEngine {
    func _testIngest(buffer: CVPixelBuffer, at seconds: Double, roi: CGRect?) {
        queue.sync {
            if let roi {
                if !self.present { self.presentSince = seconds - 3 }
                self.present = true
                self.lastPresentAt = seconds
                self.currentROI = roi
            } else {
                self.present = false
                self.currentROI = nil
            }
            self.processSample(buffer: buffer, at: seconds)
        }
    }

    func _testAnalyze() -> PulseReading {
        queue.sync { self.analyze() }
    }
}
