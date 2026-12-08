import AVFoundation

struct Event: Decodable {
    let sample: Int64
    let command: String
    let note: UInt8
    let velocity: UInt8
}

struct Performance: Decodable {
    let sampleRate: Double
    let frameCount: Int64
    let events: [Event]
}

let args = CommandLine.arguments
guard args.count == 4 else {
    fatalError("Usage: room_piano_render performance.json piano.sf2 output.wav")
}

let plan = try JSONDecoder().decode(Performance.self, from: Data(contentsOf: URL(fileURLWithPath: args[1])))
let piano = AVAudioUnitSampler()
try piano.loadSoundBankInstrument(at: URL(fileURLWithPath: args[2]), program: 0,
                                 bankMSB: UInt8(kAUSampler_DefaultMelodicBankMSB), bankLSB: 0)
let room = AVAudioUnitReverb()
room.loadFactoryPreset(.smallRoom)
room.wetDryMix = 10

let engine = AVAudioEngine()
let format = AVAudioFormat(standardFormatWithSampleRate: plan.sampleRate, channels: 2)!
engine.attach(piano)
engine.attach(room)
engine.connect(piano, to: room, format: format)
engine.connect(room, to: engine.mainMixerNode, format: format)
try engine.enableManualRenderingMode(.offline, format: format, maximumFrameCount: 4096)
try engine.start()

let output = try AVAudioFile(forWriting: URL(fileURLWithPath: args[3]), settings: format.settings)
let buffer = AVAudioPCMBuffer(pcmFormat: engine.manualRenderingFormat, frameCapacity: 4096)!

func render(until end: Int64) throws {
    while engine.manualRenderingSampleTime < end {
        let frames = AVAudioFrameCount(min(end - engine.manualRenderingSampleTime, 4096))
        let status = try engine.renderOffline(frames, to: buffer)
        guard status == .success && buffer.frameLength == frames else {
            fatalError("Incomplete offline piano render at sample \(engine.manualRenderingSampleTime)")
        }
        try output.write(from: buffer)
    }
}

for event in plan.events {
    try render(until: event.sample)
    switch event.command {
    case "on": piano.startNote(event.note, withVelocity: event.velocity, onChannel: 0)
    case "off": piano.stopNote(event.note, onChannel: 0)
    case "pedal": piano.sendController(64, withValue: event.velocity, onChannel: 0)
    default: fatalError("Unknown MIDI event \(event.command)")
    }
}
try render(until: plan.frameCount)
engine.stop()
