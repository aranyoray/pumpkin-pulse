import CoreVideo
import XCTest
@testable import PumpkinPulse

final class PulseEngineTests: XCTestCase {
    private var seed: UInt64 = 42

    private func noise() -> Double {
        seed = seed &* 6364136223846793005 &+ 1442695040888963407
        return Double(seed >> 33) / Double(UInt32.max) - 0.5
    }

    // MARK: - DSP

    func testSynthetic72BpmReads72() {
        let fs = 30.0
        let count = Int(8.5 * fs)
        var samples: [Double] = []
        for i in 0..<count {
            let t = Double(i) / fs
            let pulse = 0.02 * sin(2 * Double.pi * 1.2 * t)
            let drift = 0.004 * sin(2 * Double.pi * 0.23 * t)
            samples.append(0.5 + pulse + drift + 0.002 * noise())
        }
        let result = PulseDSP.analyze(window: samples, fs: fs)
        XCTAssertNotNil(result)
        XCTAssertEqual(result!.bpm, 72, accuracy: 3)
        XCTAssertGreaterThan(result!.quality, PulseTuning.finalGate)
    }

    func testPureNoiseDoesNotReadCleanly() {
        var samples: [Double] = []
        for _ in 0..<256 { samples.append(noise()) }
        let result = PulseDSP.analyze(window: samples, fs: 30)
        XCTAssertNotNil(result)
        XCTAssertLessThan(result!.quality, PulseTuning.estimateGate)
    }

    func testBiquadPassesPulseBand() {
        var low = Biquad.lowpass(f0: 3.5, fs: 30)
        var high = Biquad.highpass(f0: 0.75, fs: 30)
        var peak = 0.0
        for i in 0..<300 {
            let t = Double(i) / 30
            let y = high.process(low.process(sin(2 * Double.pi * 1.2 * t)))
            if i > 60 { peak = max(peak, abs(y)) }
        }
        XCTAssertGreaterThan(peak, 0.5)
        XCTAssertLessThan(peak, 1.2)
    }

    // MARK: - Geometry

    func testVisionRectMapsToStagePixels() {
        let rect = PulseEngine.pixelRect(
            fromVisionNormalized: CGRect(x: 0.25, y: 0.25, width: 0.5, height: 0.5),
            width: 480,
            height: 640
        )
        XCTAssertEqual(rect.minX, 120, accuracy: 0.001)
        XCTAssertEqual(rect.minY, 160, accuracy: 0.001)
        XCTAssertEqual(rect.width, 240, accuracy: 0.001)
        XCTAssertEqual(rect.height, 320, accuracy: 0.001)
    }

    func testNormalizeProducesPortraitStage() {
        let camera = CameraManager()
        let raw = makeRawBuffer(
            width: 640,
            height: 480,
            topLeftRect: CGRect(x: 100, y: 120, width: 160, height: 240),
            green: 1.0
        )
        guard let stage = camera.normalize(raw) else {
            return XCTFail("normalize returned nil")
        }
        XCTAssertEqual(CVPixelBufferGetWidth(stage), 480)
        XCTAssertEqual(CVPixelBufferGetHeight(stage), 640)

        // The raw rect lands at this Vision rect on the portrait stage
        // (measured from the known .leftMirrored transform).
        let inside = PulseEngine.sample(
            buffer: stage,
            visionRect: CGRect(x: 0.26, y: 0.60, width: 0.48, height: 0.23)
        )
        XCTAssertEqual(inside?.green ?? 0, 1.0, accuracy: 0.02)

        let outside = PulseEngine.sample(
            buffer: stage,
            visionRect: CGRect(x: 0.0, y: 0.0, width: 0.08, height: 0.08)
        )
        XCTAssertEqual(outside?.green ?? 1, 0.0, accuracy: 0.02)
    }

    func testSamplingIgnoresBackground() {
        let roi = CGRect(x: 0.25, y: 0.25, width: 0.5, height: 0.5)
        let buffer = makeStageBuffer(width: 480, height: 640, roi: roi, green: 1.0)
        let inside = PulseEngine.sample(buffer: buffer, visionRect: roi)
        XCTAssertEqual(inside?.green ?? 0, 1.0, accuracy: 0.01)
        let outside = PulseEngine.sample(
            buffer: buffer,
            visionRect: CGRect(x: 0.0, y: 0.0, width: 0.1, height: 0.1)
        )
        XCTAssertEqual(outside?.green ?? 1, 0.0, accuracy: 0.01)
    }

    // MARK: - Full pipeline

    func testEngineReadsSyntheticVideoFrames() {
        let engine = PulseEngine(preferHand: true)
        let roi = CGRect(x: 0.3, y: 0.3, width: 0.4, height: 0.4)
        let fs = 30.0

        // 10 s of synthetic stage frames; the ROI pulses at 72 bpm.
        for i in 0..<300 {
            let t = Double(i) / fs
            let green = 0.5 + 0.02 * sin(2 * Double.pi * 1.2 * t)
            let buffer = makeStageBuffer(width: 480, height: 640, roi: roi, green: green)
            engine._testIngest(buffer: buffer, at: t, roi: roi)
        }

        let reading = engine._testAnalyze()
        XCTAssertTrue(reading.present)
        guard let roiOut = reading.roi else {
            return XCTFail("expected a tracked ROI")
        }
        XCTAssertEqual(roiOut.minX, 0.3, accuracy: 1e-9)
        XCTAssertEqual(roiOut.minY, 0.3, accuracy: 1e-9)
        XCTAssertEqual(roiOut.width, 0.4, accuracy: 1e-9)
        XCTAssertEqual(roiOut.height, 0.4, accuracy: 1e-9)
        XCTAssertGreaterThan(reading.quality, PulseTuning.finalGate)
        XCTAssertNotNil(reading.estimate)
        XCTAssertEqual(Double(reading.estimate!), 72, accuracy: 3)
        XCTAssertNotNil(reading.bpm)
        XCTAssertEqual(Double(reading.bpm!), 72, accuracy: 3)
    }

    func testEngineRefusesToReadWithoutPresence() {
        let engine = PulseEngine(preferHand: true)
        let roi = CGRect(x: 0.3, y: 0.3, width: 0.4, height: 0.4)
        let fs = 30.0

        for i in 0..<300 {
            let t = Double(i) / fs
            let green = 0.5 + 0.02 * sin(2 * Double.pi * 1.2 * t)
            let buffer = makeStageBuffer(width: 480, height: 640, roi: roi, green: green)
            engine._testIngest(buffer: buffer, at: t, roi: nil)
        }

        let reading = engine._testAnalyze()
        XCTAssertFalse(reading.present)
        XCTAssertNil(reading.bpm)
        XCTAssertNil(reading.estimate)
        XCTAssertLessThan(reading.quality, PulseTuning.finalGate)
    }

    // MARK: - Synthetic frames

    private func makeStageBuffer(
        width: Int,
        height: Int,
        roi: CGRect,
        green: Double
    ) -> CVPixelBuffer {
        let rect = PulseEngine.pixelRect(fromVisionNormalized: roi, width: width, height: height)
        return makeRawBuffer(width: width, height: height, topLeftRect: rect, green: green)
    }

    private func makeRawBuffer(
        width: Int,
        height: Int,
        topLeftRect: CGRect,
        green: Double
    ) -> CVPixelBuffer {
        let attributes: [String: Any] = [
            kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
            kCVPixelBufferWidthKey as String: width,
            kCVPixelBufferHeightKey as String: height,
            kCVPixelBufferIOSurfacePropertiesKey as String: [String: Any](),
        ]
        var buffer: CVPixelBuffer?
        CVPixelBufferCreate(nil, width, height, kCVPixelFormatType_32BGRA, attributes as CFDictionary, &buffer)
        let pb = buffer!
        CVPixelBufferLockBaseAddress(pb, [])
        defer { CVPixelBufferUnlockBaseAddress(pb, []) }

        let base = CVPixelBufferGetBaseAddress(pb)!.assumingMemoryBound(to: UInt8.self)
        let stride = CVPixelBufferGetBytesPerRow(pb)
        memset(base, 0, stride * height)

        let value = UInt8(max(0, min(255, green * 255)))
        let x0 = max(0, Int(topLeftRect.minX))
        let y0 = max(0, Int(topLeftRect.minY))
        let x1 = min(width, Int(topLeftRect.maxX))
        let y1 = min(height, Int(topLeftRect.maxY))
        guard x1 > x0, y1 > y0 else { return pb }

        for y in y0..<y1 {
            for x in x0..<x1 {
                let offset = y * stride + x * 4
                base[offset] = 0
                base[offset + 1] = value
                base[offset + 2] = 0
                base[offset + 3] = 255
            }
        }
        return pb
    }
}
