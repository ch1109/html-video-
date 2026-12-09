// 用 Apple AVFoundation（与 Final Cut Pro 同一解码栈）读取透明母版：格式描述 + 解码帧合成到白/黑底
import AVFoundation
import CoreGraphics
import ImageIO
import UniformTypeIdentifiers

let args = CommandLine.arguments
let url = URL(fileURLWithPath: args[1]); let outDir = URL(fileURLWithPath: args[2])
let times = args[3].split(separator: ",").compactMap { Double($0) }
let asset = AVURLAsset(url: url)
let sema = DispatchSemaphore(value: 0)
Task {
  do {
    let track = try await asset.loadTracks(withMediaType: .video)[0]
    let fd = try await track.load(.formatDescriptions)[0]
    let sub = CMFormatDescriptionGetMediaSubType(fd)
    let fourcc = String(bytes: [24, 16, 8, 0].map { UInt8((sub >> $0) & 0xff) }, encoding: .ascii) ?? "?"
    let ext = CMFormatDescriptionGetExtensions(fd) as? [String: Any] ?? [:]
    let dur = try await asset.load(.duration)
    let fps = try await track.load(.nominalFrameRate)
    let size = try await track.load(.naturalSize)
    print("{\"codec\":\"\(fourcc)\",\"depth\":\(ext["Depth"] ?? "null"),\"formatName\":\"\(ext["FormatName"] ?? "")\",\"durationSec\":\(CMTimeGetSeconds(dur)),\"fps\":\(fps),\"width\":\(Int(size.width)),\"height\":\(Int(size.height))}")
    let gen = AVAssetImageGenerator(asset: asset)
    gen.requestedTimeToleranceBefore = .zero; gen.requestedTimeToleranceAfter = .zero
    for t in times {
      let (img, _) = try await gen.image(at: CMTime(seconds: t, preferredTimescale: 600))
      print("{\"time\":\(t),\"alphaInfo\":\(img.alphaInfo.rawValue),\"bitsPerComponent\":\(img.bitsPerComponent)}")
      for (name, rgb) in [("white", 1.0), ("black", 0.0)] {
        let ctx = CGContext(data: nil, width: img.width, height: img.height, bitsPerComponent: 8, bytesPerRow: 0,
                            space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
        ctx.setFillColor(CGColor(srgbRed: rgb, green: rgb, blue: rgb, alpha: 1)); ctx.fill(CGRect(x: 0, y: 0, width: img.width, height: img.height))
        ctx.draw(img, in: CGRect(x: 0, y: 0, width: img.width, height: img.height))
        let out = outDir.appendingPathComponent(String(format: "avf-%@-%.2f.png", name, t))
        let dst = CGImageDestinationCreateWithURL(out as CFURL, UTType.png.identifier as CFString, 1, nil)!
        CGImageDestinationAddImage(dst, ctx.makeImage()!, nil); CGImageDestinationFinalize(dst)
      }
    }
  } catch { print("ERROR \(error)") }
  sema.signal()
}
sema.wait()
