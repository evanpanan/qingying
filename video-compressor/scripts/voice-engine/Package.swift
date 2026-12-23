// swift-tools-version: 6.3
import PackageDescription
let package = Package(
    name: "LightVidVoice",
    platforms: [.macOS(.v14)],
    dependencies: [
        .package(url: "https://github.com/Blaizzy/mlx-audio-swift.git", revision: "ea001a1087a813abd1d73d7267fb9f807bddb319")
    ],
    targets: [.executableTarget(name: "LightVidVoice", dependencies: [
        .product(name: "MLXAudioTTS", package: "mlx-audio-swift"),
        .product(name: "MLXAudioCore", package: "mlx-audio-swift")
    ])]
)
