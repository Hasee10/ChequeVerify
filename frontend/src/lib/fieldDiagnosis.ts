/**
 * Plain-language reason why a field did not parse, from the backend's raw text only. It separates crop problems,
 * recognition errors and strict-parser rejections; it never changes the value, the parse status or the decision.
 */
import type { FieldResult } from "../api/results";
import { segmentAmountText } from "./amountWords";

export type DiagnosisCategory = "empty_output" | "letters_in_figures" | "format_rejected" | "spaces_missing" | "not_an_amount";
export interface FieldDiagnosis { category: DiagnosisCategory; title: string; detail: string }

export function diagnoseField(r: Pick<FieldResult, "field_type" | "raw_text" | "parse_status">): FieldDiagnosis | null {
  if (r.parse_status === "parsed") return null;
  const raw = (r.raw_text ?? "").trim();
  if (!raw)
    return { category: "empty_output", title: "Possible crop problem",
      detail: "The model returned no text. The box may be empty, cut through the handwriting or hold only a fragment. Check the crop." };
  if (r.field_type === "numeric") {
    if (/[A-Za-z]/.test(raw))
      return { category: "letters_in_figures", title: "Wrong region or recognition error",
        detail: "Letters were read in the figures field. The box may cover words instead of figures, or the figures were misread. Check the crop." };
    return { category: "format_rejected", title: "Rejected by the strict format",
      detail: "Characters were read but do not form an accepted amount (grouping, separators, currency marker or a misread digit). Nothing is repaired or guessed." };
  }
  const seg = segmentAmountText(raw);
  if (!/\s/.test(raw) && (seg.status === "unique" || seg.status === "ambiguous"))
    return { category: "spaces_missing", title: "Amount words without spaces",
      detail: "The letters spell amount words, but the model reads one word at a time and returns no spaces, so the strict grammar rejects the line. Crop each word separately, or check the amount yourself." };
  return { category: "not_an_amount", title: "Recognition error or not an amount",
    detail: "The text is not a valid written amount under the strict grammar: characters were misread, a word is outside the grammar, or the box does not hold an amount." };
}
