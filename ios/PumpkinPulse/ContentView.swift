import SwiftUI

struct ContentView: View {
    @StateObject private var engine = PulseEngine(preferHand: true)
    @State private var fortune: String? = Fortunes.all.randomElement()
    @State private var flameScale: CGFloat = 1.0
    @State private var fogSpin: Double = 0

    private var reading: PulseReading { engine.reading }

    var body: some View {
        ZStack {
            Color(hex: 0x08070A).ignoresSafeArea()
            RadialGradient(
                colors: [Color(hex: 0x2A1608).opacity(0.8), .clear],
                center: .top,
                startRadius: 10,
                endRadius: 520
            )
            .ignoresSafeArea()

            ScrollView {
                VStack(spacing: 18) {
                    VStack(spacing: 4) {
                        Text("Pumpkin Pulse")
                            .font(.system(size: 34, weight: .semibold, design: .serif))
                            .foregroundStyle(Color(hex: 0xE8913A))
                        Text("The glass listens for your pulse")
                            .font(.subheadline)
                            .foregroundStyle(.white.opacity(0.6))
                    }
                    .padding(.top, 12)

                    ball

                    HStack(alignment: .bottom, spacing: 22) {
                        candle
                        cameraTile
                    }

                    captureStatus
                    qualityRow

                    if let fortune, reading.bpm != nil {
                        fortuneCard(fortune)
                    }

                    Text(Fortunes.notice)
                        .font(.footnote)
                        .foregroundStyle(.white.opacity(0.45))
                        .multilineTextAlignment(.center)
                        .padding(.horizontal, 24)
                        .padding(.bottom, 18)
                }
                .padding(.horizontal, 20)
            }
        }
        .onAppear {
            engine.start()
            withAnimation(.linear(duration: 26).repeatForever(autoreverses: false)) {
                fogSpin = 360
            }
        }
        .onDisappear { engine.stop() }
        .onChange(of: reading.beat) { _, _ in
            withAnimation(.easeOut(duration: 0.12)) { flameScale = 1.35 }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.12) {
                withAnimation(.easeIn(duration: 0.28)) { flameScale = 1.0 }
            }
        }
    }

    // MARK: - Crystal ball

    private var ball: some View {
        ZStack {
            Circle()
                .fill(
                    RadialGradient(
                        colors: [Color(hex: 0x4A2C5A), Color(hex: 0x150B20)],
                        center: .center,
                        startRadius: 6,
                        endRadius: 140
                    )
                )
            Circle()
                .fill(
                    AngularGradient(
                        colors: [
                            .white.opacity(0.22), .clear,
                            .white.opacity(0.12), .clear,
                            .white.opacity(0.22),
                        ],
                        center: .center
                    )
                )
                .blur(radius: 16)
                .rotationEffect(.degrees(fogSpin))
                .opacity(0.3 + 0.7 * (1 - reading.quality))
            Circle()
                .stroke(Color(hex: 0x6B4A26), lineWidth: 7)

            VStack(spacing: 6) {
                if let bpm = reading.bpm {
                    Text("\(bpm)")
                        .font(.system(size: 60, weight: .medium, design: .serif))
                        .foregroundStyle(Color(hex: 0xF2A65A))
                    Text("beats")
                        .font(.caption)
                        .foregroundStyle(.white.opacity(0.6))
                } else if let estimate = reading.estimate {
                    Text("≈ \(estimate)")
                        .font(.system(size: 52, weight: .medium, design: .serif))
                        .foregroundStyle(Color(hex: 0xF2A65A).opacity(0.85))
                    Text("approx.")
                        .font(.caption)
                        .foregroundStyle(.white.opacity(0.6))
                } else {
                    Text(reading.present ? "The glass is listening…" : "Offer your palm to the glass…")
                        .font(.callout)
                        .foregroundStyle(.white.opacity(0.75))
                        .multilineTextAlignment(.center)
                        .padding(.horizontal, 28)
                }
            }
        }
        .frame(width: 250, height: 250)
        .shadow(color: Color(hex: 0xE8913A).opacity(0.25 * reading.quality), radius: 30)
    }

    // MARK: - Candle

    private var candle: some View {
        VStack(spacing: 2) {
            Ellipse()
                .fill(
                    LinearGradient(
                        colors: [Color(hex: 0xFFF3B0), Color(hex: 0xF28C28)],
                        startPoint: .top,
                        endPoint: .bottom
                    )
                )
                .frame(width: 16 * flameScale, height: 30 * flameScale)
                .shadow(color: .orange, radius: 14 * flameScale)
                .opacity(reading.quality > 0.3 ? 1 : 0.25)
            Rectangle()
                .fill(.gray)
                .frame(width: 2, height: 8)
            RoundedRectangle(cornerRadius: 3)
                .fill(Color(hex: 0xE8DCC0))
                .frame(width: 28, height: 74)
        }
        .frame(width: 120, height: 160, alignment: .bottom)
    }

    // MARK: - Camera tile

    private var cameraTile: some View {
        CameraPreview(session: engine.camera.session)
            .frame(width: 120, height: 160)
            .clipShape(RoundedRectangle(cornerRadius: 14))
            .overlay(CaptureGuide(active: reading.present))
            .overlay(
                RoundedRectangle(cornerRadius: 14)
                    .stroke(reading.present ? Color.green : .white.opacity(0.25), lineWidth: 2)
            )
    }

    private var captureStatus: some View {
        HStack(spacing: 8) {
            Circle()
                .fill(reading.present ? Color.green : Color(hex: 0xE8913A))
                .frame(width: 8, height: 8)
            Text(statusText)
                .font(.footnote)
                .foregroundStyle(.white.opacity(0.8))
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 7)
        .background(.white.opacity(0.07), in: Capsule())
    }

    private var statusText: String {
        if reading.present { return "Palm / face captured" }
        if engine.camera.running { return "Camera live — centre your palm or face" }
        return engine.camera.authorized ? "Starting camera…" : "Camera off"
    }

    private var qualityRow: some View {
        VStack(spacing: 6) {
            ProgressView(value: reading.quality)
                .tint(reading.quality > PulseTuning.finalGate ? .green : Color(hex: 0xE8913A))
            Text(reading.quality > PulseTuning.finalGate
                ? "The glass has found your rhythm"
                : reading.exposure < 0.18 ? "The spirits need more light" : "Hold still, mortal")
                .font(.caption)
                .foregroundStyle(.white.opacity(0.55))
        }
        .frame(maxWidth: 320)
    }

    private func fortuneCard(_ text: String) -> some View {
        VStack(spacing: 10) {
            Text("“\(text)”")
                .font(.system(.title3, design: .serif))
                .foregroundStyle(Color(hex: 0xF2D8A7))
                .multilineTextAlignment(.center)
            Button("Ask again") {
                fortune = Fortunes.all.randomElement()
            }
            .buttonStyle(.borderedProminent)
            .tint(Color(hex: 0x6B3A1F))
        }
        .padding(20)
        .frame(maxWidth: 340)
        .background(.white.opacity(0.05), in: RoundedRectangle(cornerRadius: 18))
        .overlay(
            RoundedRectangle(cornerRadius: 18)
                .stroke(Color(hex: 0xE8913A).opacity(0.35), lineWidth: 1)
        )
        .transition(.opacity)
    }
}

#Preview {
    ContentView()
}
