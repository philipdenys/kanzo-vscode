// Blanks the centre of the window title bar in a PNG, in place. VS Code always adds
// "[Extension Development Host]" to the title of a dev window, which we do not want
// in README images. The patch is filled row by row from the plain bar colour on both
// sides of the title, so gradients and translucency still blend in.
// Usage: swift redact-title.swift image.png
import CoreGraphics
import Foundation
import ImageIO

let path = CommandLine.arguments[1]
let url = URL(fileURLWithPath: path) as CFURL
guard let src = CGImageSourceCreateWithURL(url, nil), let img = CGImageSourceCreateImageAtIndex(src, 0, nil) else { exit(1) }
let w = img.width, h = img.height
guard let ctx = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0,
                          space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { exit(1) }
ctx.draw(img, in: CGRect(x: 0, y: 0, width: w, height: h))

let px = ctx.data!.assumingMemoryBound(to: UInt8.self)   // row 0 is the top of the image
let bpr = ctx.bytesPerRow
let left = Int(Double(w) * 0.09), right = Int(Double(w) * 0.89)      // plain bar on both sides of the title
let x0 = Int(Double(w) * 0.10), x1 = Int(Double(w) * 0.88)           // area to repaint
let rows = Int(Double(w) * 0.0222)                                    // stay above the tab row border

for y in 0..<rows {
  for x in x0..<x1 {
    let t = Double(x - x0) / Double(max(x1 - x0 - 1, 1))
    for c in 0..<3 {
      let a = Double(px[y * bpr + left * 4 + c]), b = Double(px[y * bpr + right * 4 + c])
      px[y * bpr + x * 4 + c] = UInt8(a + (b - a) * t)
    }
  }
}

guard let out = ctx.makeImage(),
      let dest = CGImageDestinationCreateWithURL(url, "public.png" as CFString, 1, nil) else { exit(1) }
CGImageDestinationAddImage(dest, out, nil)
exit(CGImageDestinationFinalize(dest) ? 0 : 1)
