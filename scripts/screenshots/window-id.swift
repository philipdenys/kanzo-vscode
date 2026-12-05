// Prints the id of the on-screen VS Code window whose title contains argv[1] (exit 1 if none).
// Used by capture.mjs so `screencapture -l` can grab exactly that window.
import CoreGraphics
import Foundation

let needle = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : ""
let windows = CGWindowListCopyWindowInfo([.optionOnScreenOnly], kCGNullWindowID) as? [[String: Any]] ?? []
for w in windows {
  guard (w[kCGWindowOwnerName as String] as? String) == "Code",
        (w[kCGWindowLayer as String] as? Int) == 0,
        let name = w[kCGWindowName as String] as? String,
        name.contains(needle),
        let id = w[kCGWindowNumber as String] as? Int else { continue }
  print(id)
  exit(0)
}
exit(1)
