import Foundation
import CoreGraphics
import CoreImage
import Vision

nonisolated enum DnevnikOCRRecognizer {
    /// Recognizes subjects and weighted grades from one or more Dnevnik NSO "Отметки" screenshots.
    static func recognize(images: [CGImage]) async throws -> [ParsedSubjectGrades] {
        try await Task.detached(priority: .userInitiated) {
            var pages: [ParsedOCRPage] = []
            for image in images {
                let page = try recognizeSinglePage(image: image)
                pages.append(page)
            }
            return DnevnikOCRParser.mergePages(pages)
        }.value
    }

    static func recognizeSinglePage(image: CGImage) throws -> ParsedOCRPage {
        var boxes = try runVisionOCR(on: image)
        var parsed = DnevnikOCRParser.parsePage(boxes: boxes)

        // Second-pass targeted crop OCR for any date cell whose mark was missed (common for single digits on dark backgrounds)
        if !parsed.missingCellHints.isEmpty {
            var addedAny = false
            for hint in parsed.missingCellHints {
                if let recovered = try recognizeMissingCell(in: image, hint: hint) {
                    boxes.append(recovered)
                    addedAny = true
                }
            }
            if addedAny {
                parsed = DnevnikOCRParser.parsePage(boxes: boxes)
            }
        }

        // If any non-clipped subject still mismatches its reported СР:, try an inverted high-contrast pass and pick the better result
        let hasMismatch = parsed.subjects.contains { subject in
            if case .mismatch = subject.verificationStatus { return true }
            return false
        }
        if hasMismatch, let invertedImage = makeInvertedHighContrastImage(from: image) {
            let invertedBoxes = try runVisionOCR(on: invertedImage)
            let invertedParsed = DnevnikOCRParser.parsePage(boxes: invertedBoxes)
            let originalVerified = countVerified(parsed.subjects)
            let invertedVerified = countVerified(invertedParsed.subjects)
            if invertedVerified > originalVerified {
                return invertedParsed
            }
        }

        return parsed
    }

    private static func countVerified(_ subjects: [ParsedSubjectGrades]) -> Int {
        subjects.reduce(0) { count, subject in
            if case .verified = subject.verificationStatus {
                return count + 1
            }
            return count
        }
    }

    private static func recognizeMissingCell(
        in image: CGImage,
        hint: MissingCellHint
    ) throws -> OCRTextBox? {
        let width = Double(image.width)
        let height = Double(image.height)
        let r = hint.normalizedCropRect
        let pixelRect = CGRect(
            x: r.origin.x * width,
            y: r.origin.y * height,
            width: r.size.width * width,
            height: r.size.height * height
        ).integral

        guard pixelRect.width >= 4, pixelRect.height >= 4,
              let cropped = image.cropping(to: pixelRect) else {
            return nil
        }

        let candidates: [CGImage] = [cropped] + [makeInvertedHighContrastImage(from: cropped)].compactMap { $0 }
        for candidateImage in candidates {
            let subBoxes = try runVisionOCR(on: candidateImage)
            for sub in subBoxes {
                if DnevnikOCRParser.parseGradeDigit(sub.text) != nil ||
                   DnevnikOCRParser.isNonGradeMarker(sub.text) {
                    // Map crop-local normalized coordinates back to full-image normalized coordinates
                    return OCRTextBox(
                        text: sub.text,
                        minX: r.origin.x + sub.minX * r.size.width,
                        maxX: r.origin.x + sub.maxX * r.size.width,
                        minY: r.origin.y + sub.minY * r.size.height,
                        maxY: r.origin.y + sub.maxY * r.size.height
                    )
                }
            }
        }

        return nil
    }

    private static func runVisionOCR(on image: CGImage) throws -> [OCRTextBox] {
        let request = VNRecognizeTextRequest()
        request.recognitionLevel = .accurate
        request.recognitionLanguages = ["ru-RU", "en-US"]
        request.usesLanguageCorrection = false

        let handler = VNImageRequestHandler(cgImage: image, options: [:])
        try handler.perform([request])

        let observations = request.results ?? []
        return observations.compactMap { obs in
            guard let top = obs.topCandidates(1).first else { return nil }
            let box = obs.boundingBox
            let topY = 1.0 - (box.origin.y + box.size.height)
            let bottomY = 1.0 - box.origin.y
            return OCRTextBox(
                text: top.string,
                minX: Double(box.origin.x),
                maxX: Double(box.origin.x + box.size.width),
                minY: Double(topY),
                maxY: Double(bottomY)
            )
        }
    }

    private static func makeInvertedHighContrastImage(from image: CGImage) -> CGImage? {
        let ci = CIImage(cgImage: image)
            .applyingFilter(
                "CIColorControls",
                parameters: [
                    kCIInputSaturationKey: 0.0,
                    kCIInputContrastKey: 1.75
                ]
            )
            .applyingFilter("CIColorInvert")
        let context = CIContext()
        return context.createCGImage(ci, from: ci.extent)
    }
}
