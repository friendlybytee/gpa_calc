import Foundation
import CoreGraphics

nonisolated struct OCRTextBox: Hashable, Sendable {
    let text: String
    /// Normalized 0...1 coordinates with origin at top-left.
    let minX: Double
    let maxX: Double
    let minY: Double
    let maxY: Double

    var midX: Double { (minX + maxX) * 0.5 }
    var midY: Double { (minY + maxY) * 0.5 }
    var width: Double { maxX - minX }
    var height: Double { maxY - minY }
}

nonisolated struct ParsedGradeCell: Identifiable, Hashable, Sendable {
    let id: UUID
    var dateText: String?
    var value: Int
    var weight: Double

    init(
        id: UUID = UUID(),
        dateText: String? = nil,
        value: Int,
        weight: Double = 1.0
    ) {
        self.id = id
        self.dateText = dateText
        self.value = min(5, max(2, value))
        self.weight = GradeEngine.normalizedWeight(weight)
    }

    var asGradeItem: GradeItem {
        GradeItem(
            value: value,
            weight: weight,
            label: dateText
        )
    }
}

nonisolated enum AverageVerificationStatus: Equatable, Sendable {
    case verified(average: Double)
    case mismatch(reported: Double, computed: Double)
    case clipped
    case noReportedAverage
}

nonisolated struct ParsedSubjectGrades: Identifiable, Hashable, Sendable {
    let id: UUID
    var subjectName: String
    var reportedAverage: Double?
    var grades: [ParsedGradeCell]
    var hasClippedCells: Bool
    var isSelected: Bool

    init(
        id: UUID = UUID(),
        subjectName: String,
        reportedAverage: Double? = nil,
        grades: [ParsedGradeCell] = [],
        hasClippedCells: Bool = false,
        isSelected: Bool? = nil
    ) {
        self.id = id
        self.subjectName = subjectName
        self.reportedAverage = reportedAverage
        self.grades = grades
        self.hasClippedCells = hasClippedCells
        self.isSelected = isSelected ?? !grades.isEmpty
    }

    var computedAverage: Double? {
        GradeEngine.weightedAverage(of: grades.map(\.asGradeItem))
    }

    var verificationStatus: AverageVerificationStatus {
        if grades.isEmpty {
            return hasClippedCells ? .clipped : .noReportedAverage
        }
        guard let reported = reportedAverage, let computed = computedAverage else {
            return hasClippedCells ? .clipped : .noReportedAverage
        }
        // Dnevnik NSO rounds average to 2 decimals (or integer if whole)
        let roundedComputed = (computed * 100.0).rounded() / 100.0
        if abs(roundedComputed - reported) <= 0.015 {
            return .verified(average: computed)
        }
        if hasClippedCells {
            return .clipped
        }
        return .mismatch(reported: reported, computed: computed)
    }
}

nonisolated struct MissingCellHint: Hashable, Sendable {
    let dateBox: OCRTextBox
    /// Normalized top-left crop rect around the mark area below the date.
    let normalizedCropRect: CGRect
}

nonisolated struct ParsedOCRPage: Sendable {
    let subjects: [ParsedSubjectGrades]
    let leadingOrphanCells: [ParsedGradeCell]
    let missingCellHints: [MissingCellHint]
}

nonisolated enum DnevnikOCRParser {
    private static let bottomClipThresholdY: Double = 0.955
    private static let topContentStartY: Double = 0.175

    // MARK: - Single Page Parsing

    static func parsePage(boxes: [OCRTextBox]) -> ParsedOCRPage {
        let headers = detectSubjectHeaders(in: boxes)
        var missingHints: [MissingCellHint] = []

        // Capture any grade cells visible above the first subject header (for scrolled continuation pages)
        let firstHeaderY = headers.first?.minY ?? 1.0
        let leadingBandBoxes = boxes.filter { $0.minY >= topContentStartY && $0.maxY <= firstHeaderY - 0.005 }
        let leadingExtraction = extractCells(in: leadingBandBoxes, missingHints: &missingHints)

        var parsedSubjects: [ParsedSubjectGrades] = []
        for (idx, header) in headers.enumerated() {
            let bandTop = header.maxY + 0.004
            let bandBottom = (idx + 1 < headers.count) ? (headers[idx + 1].minY - 0.004) : 1.0

            let bandBoxes = boxes.filter { box in
                box.midY >= bandTop && box.midY <= bandBottom
            }

            let extraction = extractCells(in: bandBoxes, missingHints: &missingHints)
            let subject = ParsedSubjectGrades(
                subjectName: header.name,
                reportedAverage: header.reportedAverage,
                grades: extraction.cells,
                hasClippedCells: extraction.hasClippedCells
            )
            parsedSubjects.append(subject)
        }

        return ParsedOCRPage(
            subjects: parsedSubjects,
            leadingOrphanCells: leadingExtraction.cells,
            missingCellHints: missingHints
        )
    }

    // MARK: - Multi-Page Merging

    static func mergePages(_ pages: [ParsedOCRPage]) -> [ParsedSubjectGrades] {
        var merged: [ParsedSubjectGrades] = []

        for page in pages {
            // Attach leading continuation cells (scrolled off header) to the previous page's last subject
            if !page.leadingOrphanCells.isEmpty, var last = merged.last {
                let combined = mergeCellLists(last.grades, page.leadingOrphanCells)
                last.grades = combined
                if let reported = last.reportedAverage,
                   let computed = last.computedAverage,
                   abs(((computed * 100.0).rounded() / 100.0) - reported) <= 0.015 {
                    last.hasClippedCells = false
                }
                last.isSelected = !last.grades.isEmpty
                merged[merged.count - 1] = last
            }

            for incoming in page.subjects {
                let normalizedIncoming = normalizeSubjectName(incoming.subjectName)
                if let existingIdx = merged.firstIndex(where: { normalizeSubjectName($0.subjectName) == normalizedIncoming }) {
                    merged[existingIdx] = mergeTwoSubjects(merged[existingIdx], incoming)
                } else {
                    merged.append(incoming)
                }
            }
        }

        return merged
    }

    static func normalizeSubjectName(_ name: String) -> String {
        name
            .trimmingCharacters(in: .whitespacesAndNewlines)
            .lowercased()
            .replacingOccurrences(of: "ё", with: "е")
            .components(separatedBy: .whitespacesAndNewlines)
            .filter { !$0.isEmpty }
            .joined(separator: " ")
    }

    // MARK: - Header Detection

    private struct SubjectHeader {
        let name: String
        let reportedAverage: Double?
        let minY: Double
        let maxY: Double
    }

    private static func detectSubjectHeaders(in boxes: [OCRTextBox]) -> [SubjectHeader] {
        // Find all "СР:" / "CP:" markers on the right side
        var srMarkers: [(box: OCRTextBox, average: Double?)] = []

        for box in boxes where box.minX >= 0.68 && box.minY >= topContentStartY {
            let trimmed = box.text.trimmingCharacters(in: .whitespacesAndNewlines)
            guard let srMatch = parseSRMarker(trimmed) else { continue }

            var avg = srMatch.inlineAverage
            if avg == nil {
                // Look for an adjacent number to the right on the same horizontal line
                let candidates = boxes.filter { other in
                    other != box &&
                    other.minX >= box.minX + 0.02 &&
                    abs(other.midY - box.midY) <= 0.016
                }
                .sorted { $0.minX < $1.minX }

                for candidate in candidates {
                    if let parsedAvg = parseAverageNumber(candidate.text) {
                        avg = parsedAvg
                        break
                    }
                }
            }

            srMarkers.append((box: box, average: avg))
        }

        srMarkers.sort { $0.box.midY < $1.box.midY }

        var headers: [SubjectHeader] = []
        for marker in srMarkers {
            // Find left-aligned subject name boxes on the same row as the СР: marker
            let nameBoxes = boxes.filter { box in
                box.maxX <= marker.box.minX - 0.01 &&
                abs(box.midY - marker.box.midY) <= 0.018 &&
                parseDateToken(box.text) == nil &&
                parseWeightToken(box.text) == nil
            }
            .sorted { $0.minX < $1.minX }

            guard !nameBoxes.isEmpty else { continue }
            let joinedName = nameBoxes
                .map { $0.text.trimmingCharacters(in: .whitespacesAndNewlines) }
                .filter { !$0.isEmpty }
                .joined(separator: " ")

            guard !joinedName.isEmpty else { continue }

            let minY = min(marker.box.minY, nameBoxes.map(\.minY).min() ?? marker.box.minY)
            let maxY = max(marker.box.maxY, nameBoxes.map(\.maxY).max() ?? marker.box.maxY)

            headers.append(
                SubjectHeader(
                    name: joinedName,
                    reportedAverage: marker.average,
                    minY: minY,
                    maxY: maxY
                )
            )
        }

        return headers
    }

    // MARK: - Cell Extraction

    private struct CellExtractionResult {
        let cells: [ParsedGradeCell]
        let hasClippedCells: Bool
    }

    private static func extractCells(
        in bandBoxes: [OCRTextBox],
        missingHints: inout [MissingCellHint]
    ) -> CellExtractionResult {
        let dateBoxes = bandBoxes.compactMap { box -> (box: OCRTextBox, date: String)? in
            guard let normalizedDate = parseDateToken(box.text) else { return nil }
            return (box, normalizedDate)
        }

        guard !dateBoxes.isEmpty else {
            return CellExtractionResult(cells: [], hasClippedCells: false)
        }

        // Group dates into visual rows (top-to-bottom), then sort each row left-to-right
        let sortedByY = dateBoxes.sorted { lhs, rhs in
            if abs(lhs.box.midY - rhs.box.midY) <= 0.022 {
                return lhs.box.midX < rhs.box.midX
            }
            return lhs.box.midY < rhs.box.midY
        }

        var rows: [[(box: OCRTextBox, date: String)]] = []
        for entry in sortedByY {
            if var lastRow = rows.last, let firstInRow = lastRow.first,
               abs(entry.box.midY - firstInRow.box.midY) <= 0.024 {
                lastRow.append(entry)
                rows[rows.count - 1] = lastRow
            } else {
                rows.append([entry])
            }
        }
        let orderedDates = rows.flatMap { row in
            row.sorted { $0.box.midX < $1.box.midX }
        }

        var cells: [ParsedGradeCell] = []
        var hasClippedCells = false
        var usedBoxIndices: Set<Int> = []

        for entry in orderedDates {
            let dBox = entry.box

            // Find mark box directly below the date
            let markCandidate = findBestBox(
                in: bandBoxes,
                excluding: usedBoxIndices,
                predicate: { box in
                    box != dBox &&
                    box.minY >= dBox.minY + 0.006 &&
                    box.minY <= dBox.maxY + 0.028 &&
                    abs(box.midX - dBox.midX) <= 0.052 &&
                    parseDateToken(box.text) == nil &&
                    parseWeightToken(box.text) == nil &&
                    (parseGradeDigit(box.text) != nil || isNonGradeMarker(box.text))
                },
                score: { box in
                    abs(box.midX - dBox.midX) * 2.0 + abs(box.minY - dBox.maxY)
                }
            )

            // Find optional weight box below the mark
            let weightCandidate = findBestBox(
                in: bandBoxes,
                excluding: usedBoxIndices,
                predicate: { box in
                    box != dBox &&
                    box.minY >= dBox.maxY + 0.014 &&
                    box.minY <= dBox.maxY + 0.058 &&
                    abs(box.midX - dBox.midX) <= 0.068 &&
                    parseWeightToken(box.text) != nil
                },
                score: { box in
                    abs(box.midX - dBox.midX) * 2.0 + abs(box.minY - (dBox.maxY + 0.028))
                }
            )

            if let mark = markCandidate {
                usedBoxIndices.insert(mark.index)
                if let grade = parseGradeDigit(mark.box.text) {
                    var weight = 1.0
                    if let weightHit = weightCandidate,
                       let parsedW = parseWeightToken(weightHit.box.text) {
                        weight = parsedW
                        usedBoxIndices.insert(weightHit.index)
                    }
                    cells.append(
                        ParsedGradeCell(
                            dateText: entry.date,
                            value: grade,
                            weight: weight
                        )
                    )
                }
                // If it's a non-grade marker (e.g., "Н"), intentionally skip it.
            } else {
                // No mark box found under this date
                if dBox.maxY >= bottomClipThresholdY {
                    hasClippedCells = true
                } else {
                    // Emit crop hint for targeted second-pass OCR (e.g. missed single digit on dark background)
                    let cropX = max(0.0, dBox.midX - 0.055)
                    let cropY = max(0.0, dBox.maxY - 0.004)
                    let cropW = min(1.0 - cropX, 0.11)
                    let cropH = min(1.0 - cropY, 0.036)
                    if cropW > 0.02 && cropH > 0.01 {
                        missingHints.append(
                            MissingCellHint(
                                dateBox: dBox,
                                normalizedCropRect: CGRect(x: cropX, y: cropY, width: cropW, height: cropH)
                            )
                        )
                    }
                }
            }
        }

        return CellExtractionResult(cells: cells, hasClippedCells: hasClippedCells)
    }

    private static func findBestBox(
        in boxes: [OCRTextBox],
        excluding used: Set<Int>,
        predicate: (OCRTextBox) -> Bool,
        score: (OCRTextBox) -> Double
    ) -> (index: Int, box: OCRTextBox)? {
        var best: (index: Int, box: OCRTextBox, score: Double)?
        for (idx, box) in boxes.enumerated() where !used.contains(idx) && predicate(box) {
            let s = score(box)
            if best == nil || s < best!.score {
                best = (idx, box, s)
            }
        }
        return best.map { ($0.index, $0.box) }
    }

    // MARK: - Merge Helpers

    private static func mergeTwoSubjects(
        _ first: ParsedSubjectGrades,
        _ second: ParsedSubjectGrades
    ) -> ParsedSubjectGrades {
        let reported = first.reportedAverage ?? second.reportedAverage

        // If one of the two is already completely verified against reportedAverage and the other isn't, keep the verified one
        if case .verified = first.verificationStatus, second.verificationStatus != first.verificationStatus {
            return first
        }
        if case .verified = second.verificationStatus, first.verificationStatus != second.verificationStatus {
            return second
        }

        // If one has 0 grades (e.g., clipped header at bottom of page 1), take the other's grades
        if first.grades.isEmpty {
            return ParsedSubjectGrades(
                subjectName: first.subjectName,
                reportedAverage: reported,
                grades: second.grades,
                hasClippedCells: second.hasClippedCells
            )
        }
        if second.grades.isEmpty {
            return ParsedSubjectGrades(
                subjectName: first.subjectName,
                reportedAverage: reported,
                grades: first.grades,
                hasClippedCells: first.hasClippedCells
            )
        }

        let mergedGrades = mergeCellLists(first.grades, second.grades)
        var result = ParsedSubjectGrades(
            subjectName: first.subjectName,
            reportedAverage: reported,
            grades: mergedGrades,
            hasClippedCells: first.hasClippedCells && second.hasClippedCells
        )
        if case .verified = result.verificationStatus {
            result.hasClippedCells = false
        }
        return result
    }

    /// Merges two ordered lists of grade cells with suffix-prefix overlap deduplication.
    static func mergeCellLists(_ lhs: [ParsedGradeCell], _ rhs: [ParsedGradeCell]) -> [ParsedGradeCell] {
        guard !lhs.isEmpty else { return rhs }
        guard !rhs.isEmpty else { return lhs }

        let maxOverlap = min(lhs.count, rhs.count)
        for overlap in stride(from: maxOverlap, through: 1, by: -1) {
            let lhsTail = lhs[(lhs.count - overlap)...]
            let rhsHead = rhs[..<overlap]
            let matches = zip(lhsTail, rhsHead).allSatisfy { a, b in
                a.value == b.value &&
                abs(a.weight - b.weight) < 1e-4 &&
                a.dateText == b.dateText
            }
            if matches {
                return lhs + rhs[overlap...]
            }
        }

        return lhs + rhs
    }

    // MARK: - Token Parsers

    private struct SRMatch {
        let inlineAverage: Double?
    }

    private static func parseSRMarker(_ raw: String) -> SRMatch? {
        let cleaned = raw
            .trimmingCharacters(in: .whitespacesAndNewlines)
            .uppercased()
        // Matches "СР:", "CP:", "СР: 4.78", "CP: 5", "СР 4,69"
        let pattern = #"^(?:СР|CP)\s*:?\s*(\d(?:[.,]\d{1,2})?)?$"#
        guard let regex = try? NSRegularExpression(pattern: pattern),
              let match = regex.firstMatch(in: cleaned, range: NSRange(cleaned.startIndex..., in: cleaned)) else {
            return nil
        }

        if let range = Range(match.range(at: 1), in: cleaned) {
            let numStr = String(cleaned[range]).replacingOccurrences(of: ",", with: ".")
            return SRMatch(inlineAverage: Double(numStr))
        }
        return SRMatch(inlineAverage: nil)
    }

    private static func parseAverageNumber(_ raw: String) -> Double? {
        let cleaned = raw
            .trimmingCharacters(in: .whitespacesAndNewlines)
            .replacingOccurrences(of: ",", with: ".")
        guard let value = Double(cleaned), value >= 1.0, value <= 5.0 else {
            return nil
        }
        return value
    }

    static func parseDateToken(_ raw: String) -> String? {
        let cleaned = raw
            .trimmingCharacters(in: .whitespacesAndNewlines)
            .replacingOccurrences(of: ",", with: ".")
        let pattern = #"^(\d{2})\.(\d{2})$"#
        guard let regex = try? NSRegularExpression(pattern: pattern),
              let match = regex.firstMatch(in: cleaned, range: NSRange(cleaned.startIndex..., in: cleaned)),
              let dRange = Range(match.range(at: 1), in: cleaned),
              let mRange = Range(match.range(at: 2), in: cleaned),
              let day = Int(cleaned[dRange]),
              let month = Int(cleaned[mRange]),
              (1...31).contains(day),
              (1...12).contains(month) else {
            return nil
        }
        return cleaned
    }

    static func parseGradeDigit(_ raw: String) -> Int? {
        let cleaned = raw
            .trimmingCharacters(in: CharacterSet.whitespacesAndNewlines.union(.punctuationCharacters))
        guard cleaned.count == 1, let value = Int(cleaned), (2...5).contains(value) else {
            return nil
        }
        return value
    }

    static func isNonGradeMarker(_ raw: String) -> Bool {
        let cleaned = raw
            .trimmingCharacters(in: .whitespacesAndNewlines)
            .uppercased()
        let markers: Set<String> = ["Н", "H", "Б", "У", "О", "З", "Н/А", "H/A", "ОСВ", "ЗАЧ", "НЗ", "-", "—", "•"]
        return markers.contains(cleaned)
    }

    static func parseWeightToken(_ raw: String) -> Double? {
        let cleaned = raw
            .trimmingCharacters(in: .whitespacesAndNewlines)
            .replacingOccurrences(of: ",", with: ".")
        let pattern = #"^[×xXхХ*]\s*(\d+(?:\.\d{1,2})?)$"#
        guard let regex = try? NSRegularExpression(pattern: pattern),
              let match = regex.firstMatch(in: cleaned, range: NSRange(cleaned.startIndex..., in: cleaned)),
              let range = Range(match.range(at: 1), in: cleaned),
              let value = Double(cleaned[range]),
              value >= 0.1, value <= 20.0 else {
            return nil
        }
        return GradeEngine.normalizedWeight(value)
    }
}
