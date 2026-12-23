import MLX
import Foundation
import MLXAudioCore
import MLXAudioTTS

// The parent passes only local, verified model paths. No Hub lookups or speech in argv.
struct Request: Decodable {
    let model: String
    let reference: String?
    let transcript: String?
    let style: String?
    let language: String
    let lines: [String]
}

func generate(_ request: Request, in folder: URL) async throws {
    GPU.metallib = URL(fileURLWithPath: request.model).appendingPathComponent("mlx.metallib")
    let model = try await Qwen3TTSModel.fromModelDirectory(URL(fileURLWithPath: request.model))
    let reference = try request.reference.map {
        try loadAudioArray(from: URL(fileURLWithPath: $0), sampleRate: model.sampleRate).1
    }
    for (index, text) in request.lines.enumerated() {
        let audio = try await model.generate(
            text: text, voice: request.style, refAudio: reference, refText: request.transcript,
            language: request.language, generationParameters: model.defaultGenerationParameters
        )
        let samples = audio.asArray(Float.self)
        guard !samples.isEmpty, samples.allSatisfy({ $0.isFinite }),
              samples.contains(where: { abs($0) > 0.001 }) else { throw CocoaError(.fileReadCorruptFile) }
        try AudioUtils.writeWavFile(samples: samples, sampleRate: model.sampleRate,
            fileURL: folder.appendingPathComponent("speech-\(index).wav"))
        print("generated \(index + 1)")
    }
}

do {
    let file = URL(fileURLWithPath: CommandLine.arguments[1])
    let request = try JSONDecoder().decode(Request.self, from: Data(contentsOf: file))
    try await generate(request, in: file.deletingLastPathComponent())
} catch {
    FileHandle.standardError.write(Data("Voice generation failed\n".utf8))
    exit(1)
}
