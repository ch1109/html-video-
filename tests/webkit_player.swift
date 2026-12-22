// 用系统 WebKit（Safari 同一内核）真实播放离线作品包：播放、暂停、跳到第 8 秒、播到结尾、重播。
import Cocoa
import WebKit
let file = URL(fileURLWithPath: CommandLine.arguments[1]), out = CommandLine.arguments[2]
let precise = ProcessInfo.processInfo.beginActivity(options: [.userInitiated, .latencyCritical], reason: "playback check")
let app = NSApplication.shared; app.setActivationPolicy(.accessory)
let cfg = WKWebViewConfiguration(); cfg.mediaTypesRequiringUserActionForPlayback = []
let web = WKWebView(frame: NSRect(x: 0, y: 0, width: 640, height: 400), configuration: cfg)
// 被遮住的窗口会暂停动画：测试中关闭遮挡检测，并行时按参数错开位置
web.setValue(false, forKey: "windowOcclusionDetectionEnabled")
let left = CommandLine.arguments.count > 3 ? Double(CommandLine.arguments[3])! : 0
let win = NSWindow(contentRect: NSRect(x: left, y: 80, width: 640, height: 400), styleMask: [.titled], backing: .buffered, defer: false)
win.contentView = web; win.level = .floating; win.orderFrontRegardless()
web.loadFileURL(file, allowingReadAccessTo: file)
let probe = "JSON.stringify({clock:parseFloat(document.getElementById('clock').textContent),res:document.getElementById('res').textContent,sound:document.getElementById('sound').textContent,button:document.querySelector('.avs-toggle').getAttribute('aria-label')})"
func js(_ s: String, _ n: String) { web.evaluateJavaScript(s) { r, e in print(n, r ?? "nil", e?.localizedDescription ?? "") ; fflush(stdout) } }
func shot(_ n: String) { web.takeSnapshot(with: nil) { i, _ in if let t = i?.tiffRepresentation, let b = NSBitmapImageRep(data: t) { try? b.representation(using: .png, properties: [:])?.write(to: URL(fileURLWithPath: out + "/" + n + ".png")) } } }
func at(_ s: Double, _ f: @escaping () -> Void) { DispatchQueue.main.asyncAfter(deadline: .now() + s, execute: f) }
let toggle = "document.querySelector('.avs-toggle').click()"
let seek = "(()=>{const s=document.querySelector('.avs-seek');s.value=8;s.dispatchEvent(new Event('input'));s.dispatchEvent(new Event('change'));return 8})()"
at(3) { js(probe, "loaded"); shot("loaded") }
at(3.5) { js(toggle, "play") }
at(6.5) { js(probe, "playing3s"); js(toggle, "pause") }
at(7) { js(probe, "paused-a") }
at(8) { js(probe, "paused-b"); js(seek, "seek8") }
at(8.7) { js(probe, "seeked"); shot("seek8"); js(toggle, "play") }
at(14) { js(probe, "end"); shot("end"); js(toggle, "replay") }
at(15.4) { js(probe, "replayed") }
at(17) { exit(0) }
app.run()
