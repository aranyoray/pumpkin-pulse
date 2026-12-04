// Live camera preview with a fixed centre capture guide.
// The guide is the sampled region, so no fragile coordinate mapping is needed.

import AVFoundation
import SwiftUI

final class PreviewView: UIView {
    override class var layerClass: AnyClass { AVCaptureVideoPreviewLayer.self }

    var previewLayer: AVCaptureVideoPreviewLayer { layer as! AVCaptureVideoPreviewLayer }

    func attach(session: AVCaptureSession) {
        previewLayer.session = session
        previewLayer.videoGravity = .resizeAspectFill
        configureConnection()
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        configureConnection()
    }

    private func configureConnection() {
        guard let connection = previewLayer.connection else { return }
        if connection.isVideoRotationAngleSupported(90) {
            connection.videoRotationAngle = 90
        }
        if connection.isVideoMirroringSupported {
            connection.isVideoMirrored = true
        }
    }
}

struct CameraPreview: UIViewRepresentable {
    let session: AVCaptureSession

    func makeUIView(context: Context) -> PreviewView {
        let view = PreviewView()
        view.attach(session: session)
        return view
    }

    func updateUIView(_ uiView: PreviewView, context: Context) {}
}

/// Crisp ROI outline when a face/palm is tracked; dashed guide otherwise.
struct RoiOverlay: View {
    let roi: CGRect?

    var body: some View {
        GeometryReader { geo in
            if let roi {
                RoundedRectangle(cornerRadius: 8)
                    .stroke(Color.green, lineWidth: 2)
                    .frame(
                        width: roi.width * geo.size.width,
                        height: roi.height * geo.size.height
                    )
                    .position(
                        x: roi.midX * geo.size.width,
                        y: roi.midY * geo.size.height
                    )
            } else {
                CaptureGuide(active: false)
            }
        }
    }
}

/// Dashed centre guide showing where to hold a palm or face.
struct CaptureGuide: View {
    var active: Bool

    var body: some View {
        RoundedRectangle(cornerRadius: 14)
            .strokeBorder(
                active ? Color.green : Color.white.opacity(0.55),
                style: StrokeStyle(lineWidth: 2, dash: [9, 7])
            )
            .padding(10)
            .animation(.easeInOut(duration: 0.2), value: active)
    }
}

extension Color {
    init(hex: UInt32) {
        self.init(
            .sRGB,
            red: Double((hex >> 16) & 0xFF) / 255,
            green: Double((hex >> 8) & 0xFF) / 255,
            blue: Double(hex & 0xFF) / 255,
            opacity: 1
        )
    }
}
