/**
 * International Grade Converter (Free Tool 10) — evidence-based grade conversion.
 *
 * Principles:
 * - A grade is converted only by a method that names its source organisation,
 *   official URL, jurisdiction, rounding rule, limitations and version. If no
 *   trustworthy method applies to the student's qualification and destination,
 *   the result says so ("official assessment required" or "insufficient
 *   information") instead of inventing an equivalent.
 * - No defaults for passing grades: Indian (and other) institutions use
 *   different minimum passing CGPAs and percentages, so the student must enter
 *   the lowest passing grade from their own institution's grading scale.
 * - A 10-point CGPA is never multiplied by 10 and called a percentage. A CGPA
 *   → percentage rule is applied only when the issuing body publishes it (CBSE's
 *   indicative ×9.5 for its own CGPA), or when the student enters their own
 *   institution's published formula.
 * - An SGPA is a semester result. A cumulative grade is computed from several
 *   semesters only with their credits (credit-weighted mean), never by a plain
 *   average of SGPAs.
 * - All arithmetic is exact (rational numbers over BigInt), then rounded or
 *   truncated once, as the method's own rule says.
 */

export const GRADE_TOOL_ID = "international-grade-converter";
export const GRADE_SCHEMA_VERSION = 1;

// ---------------------------------------------------------------- exact rationals

const Z = BigInt(0);
const ONE = BigInt(1);
const TEN = BigInt(10);

export type Q = { n: bigint; d: bigint };

function gcd(a: bigint, b: bigint): bigint {
  let x = a < Z ? -a : a;
  let y = b < Z ? -b : b;
  while (y) [x, y] = [y, x % y];
  return x || ONE;
}
export function q(n: bigint, d: bigint = ONE): Q {
  if (d === Z) throw new Error("zero denominator");
  if (d < Z) [n, d] = [-n, -d];
  const g = gcd(n, d);
  return { n: n / g, d: d / g };
}
export const qAdd = (a: Q, b: Q) => q(a.n * b.d + b.n * a.d, a.d * b.d);
export const qSub = (a: Q, b: Q) => q(a.n * b.d - b.n * a.d, a.d * b.d);
export const qMul = (a: Q, b: Q) => q(a.n * b.n, a.d * b.d);
export const qDiv = (a: Q, b: Q) => q(a.n * b.d, a.d * b.n);
export const qCmp = (a: Q, b: Q) => {
  const l = a.n * b.d;
  const r = b.n * a.d;
  return l < r ? -1 : l > r ? 1 : 0;
};
export const qIsZero = (a: Q) => a.n === Z;

const DEC = /^\s*(\d{1,6})(?:[.,](\d{1,4}))?\s*$/;
/** "7.88" → 788/100. Accepts a decimal comma. Non-negative, up to 4 decimals. */
export function parseQ(text: string): Q | null {
  const m = DEC.exec(text);
  if (!m) return null;
  const frac = m[2] ?? "";
  return q(BigInt(m[1] + frac), TEN ** BigInt(frac.length));
}

/** Half away from zero to `places` decimals. */
export function roundQ(a: Q, places: number): string {
  const s = TEN ** BigInt(places);
  const neg = a.n < Z;
  const abs = neg ? -a.n : a.n;
  const v = (abs * s * BigInt(2) + a.d) / (BigInt(2) * a.d);
  return fmt(neg ? -v : v, places);
}
/** Cut after `places` decimals, without rounding (towards zero). */
export function truncQ(a: Q, places: number): string {
  const s = TEN ** BigInt(places);
  return fmt((a.n * s) / a.d, places);
}
function fmt(v: bigint, places: number): string {
  const neg = v < Z;
  const abs = neg ? -v : v;
  if (places === 0) return `${neg ? "-" : ""}${abs}`;
  const s = TEN ** BigInt(places);
  return `${neg ? "-" : ""}${abs / s}.${(abs % s).toString().padStart(places, "0")}`;
}

// ---------------------------------------------------------------- inputs

export type GradingSystem = "cgpa_10" | "gpa_4" | "gpa_other" | "sgpa" | "percentage" | "marks" | "letter" | "classification" | "custom_scale";
export const GRADING_SYSTEM_LABEL: Record<GradingSystem, string> = {
  cgpa_10: "CGPA on a 10-point scale",
  gpa_4: "GPA on a 4-point scale",
  gpa_other: "GPA or grade on another numeric scale",
  sgpa: "SGPA (semester grade point averages)",
  percentage: "Percentage",
  marks: "Marks obtained out of maximum marks",
  letter: "Letter grades (A, B, C …)",
  classification: "Degree classification or division (e.g. First Class)",
  custom_scale: "My institution's own numeric scale",
};

export type QualificationLevel = "secondary" | "diploma" | "bachelor" | "master" | "other";
export const LEVEL_LABEL: Record<QualificationLevel, string> = {
  secondary: "Secondary school (e.g. Class 12)",
  diploma: "Diploma",
  bachelor: "Bachelor's degree",
  master: "Master's degree",
  other: "Other",
};

export type Direction = "higher_better" | "lower_better";

export type SemesterRow = { id: string; label: string; sgpa: string; credits: string };
export type SubjectRow = { id: string; name: string; grade: string; credits: string };
export type LetterRow = { id: string; letter: string; value: string };

/** A student-entered conversion published by a receiving institution or evaluator. */
export type CustomConversion = {
  id: string;
  destination: string;
  kind: "linear" | "table";
  /** target = a × grade + b */
  a: string;
  b: string;
  /** table rows: source grade at or above `from` → target value */
  table: { id: string; from: string; to: string }[];
  targetScale: string;
  institution: string;
  sourceUrl: string;
};

export type GradeInputs = {
  country: string;
  institution: string;
  board: "" | "cbse" | "other";
  level: QualificationLevel;
  system: GradingSystem;
  achieved: string;
  best: string;
  lowestPass: string;
  maxMarks: string;
  passMarks: string;
  direction: Direction;
  /** "overall": the grade on the marksheet; "subjects": credit-weighted subject grades */
  basis: "overall" | "subjects";
  semesters: SemesterRow[];
  subjects: SubjectRow[];
  letterScale: LetterRow[];
  letterAchieved: string;
  classification: string;
  destinations: string[];
  custom: CustomConversion[];
  /** the student's own published CGPA→percentage formula, applied only if they enter it */
  institutionFormula: { a: string; b: string; sourceUrl: string };
};

export const EMPTY_GRADE_INPUTS: GradeInputs = {
  country: "IN",
  institution: "",
  board: "",
  level: "bachelor",
  system: "cgpa_10",
  achieved: "",
  best: "",
  lowestPass: "",
  maxMarks: "",
  passMarks: "",
  direction: "higher_better",
  basis: "overall",
  semesters: [],
  subjects: [],
  letterScale: [],
  letterAchieved: "",
  classification: "",
  destinations: ["DE"],
  custom: [],
  institutionFormula: { a: "", b: "", sourceUrl: "" },
};

// ---------------------------------------------------------------- the normalised source grade

/** The student's grade on a linear numeric scale: Nd between the best (Nmax) and lowest passing (Nmin) values. */
export type LinearGrade = {
  nd: Q;
  nmax: Q;
  nmin: Q;
  /** human description of the original, e.g. "7.88 / 10 (CGPA)" */
  original: string;
  steps: string[];
};

export type Normalised = { ok: true; grade: LinearGrade } | { ok: false; status: "insufficient" | "failing" | "invalid"; problems: string[]; original: string };

function directionOf(i: GradeInputs, nmax: Q, nmin: Q): string | null {
  const c = qCmp(nmax, nmin);
  if (c === 0) return "The best grade and the lowest passing grade cannot be the same.";
  if (i.direction === "higher_better" && c < 0) return "With 'higher is better', the best grade must be above the lowest passing grade.";
  if (i.direction === "lower_better" && c > 0) return "With 'lower is better', the best grade must be below the lowest passing grade.";
  return null;
}

function between(nd: Q, nmax: Q, nmin: Q, higherBetter: boolean): "ok" | "failing" | "beyond_best" {
  if (higherBetter) {
    if (qCmp(nd, nmax) > 0) return "beyond_best";
    if (qCmp(nd, nmin) < 0) return "failing";
  } else {
    if (qCmp(nd, nmax) < 0) return "beyond_best";
    if (qCmp(nd, nmin) > 0) return "failing";
  }
  return "ok";
}

const SCALE_BEST: Partial<Record<GradingSystem, string>> = { cgpa_10: "10", gpa_4: "4", percentage: "100", sgpa: "10" };

export function weightedMean(rows: { value: string; credits: string }[], label: string): { ok: true; mean: Q; steps: string[] } | { ok: false; problems: string[] } {
  const problems: string[] = [];
  let sum = q(Z);
  let credits = q(Z);
  const parts: string[] = [];
  rows.forEach((r, k) => {
    const v = parseQ(r.value);
    const c = parseQ(r.credits);
    if (!v) problems.push(`${label} ${k + 1}: enter the grade as a number.`);
    if (!c || qIsZero(c)) problems.push(`${label} ${k + 1}: enter its credits (more than 0).`);
    if (v && c && !qIsZero(c)) {
      sum = qAdd(sum, qMul(v, c));
      credits = qAdd(credits, c);
      parts.push(`${r.value.trim()}×${r.credits.trim()}`);
    }
  });
  if (rows.length < 1) problems.push(`Add at least one ${label.toLowerCase()}.`);
  if (problems.length) return { ok: false, problems };
  const mean = qDiv(sum, credits);
  return { ok: true, mean, steps: [`Credit-weighted mean = (${parts.join(" + ")}) ÷ ${truncQ(credits, 2).replace(/\.00$/, "")} credits = ${roundQ(mean, 4)}`] };
}

/** Turns the student's inputs into one linear grade (Nd, Nmax, Nmin), or says what is missing. */
export function normalise(i: GradeInputs): Normalised {
  const problems: string[] = [];
  const steps: string[] = [];
  let nd: Q | null = null;
  let original = "";

  if (i.system === "classification") {
    return { ok: false, status: "insufficient", problems: ["A degree classification (such as First Class) is not a number on a scale. Enter the underlying CGPA, percentage or marks from your marksheet, or use your receiving institution's published equivalence."], original: i.classification.trim() || "Classification" };
  }

  // best and lowest passing grade
  let bestText = i.best.trim() || SCALE_BEST[i.system] || "";
  let passText = i.lowestPass.trim();
  if (i.system === "marks") {
    bestText = i.maxMarks.trim();
    passText = i.passMarks.trim();
  }
  if (i.system === "letter") {
    const rows = i.letterScale.filter((r) => r.letter.trim());
    const vals = rows.map((r) => ({ r, v: parseQ(r.value) }));
    if (rows.length < 2) problems.push("Enter your institution's letter scale: each letter and the number it stands for (at least the best and the lowest passing letter).");
    if (vals.some((x) => !x.v)) problems.push("Each letter needs a number, e.g. A = 10 or A = 4.");
    const got = vals.find((x) => x.r.letter.trim().toUpperCase() === i.letterAchieved.trim().toUpperCase());
    if (!i.letterAchieved.trim()) problems.push("Enter the letter grade you achieved.");
    else if (!got) problems.push(`"${i.letterAchieved.trim()}" is not in the letter scale you entered.`);
    if (!problems.length && got?.v) {
      nd = got.v;
      original = `${i.letterAchieved.trim()} (letter grade; ${got.r.letter.trim()} = ${got.r.value.trim()} on your institution's scale)`;
      steps.push(`Letter ${got.r.letter.trim()} = ${got.r.value.trim()} on your institution's published scale.`);
    }
  }

  const nmax = parseQ(bestText);
  const nmin = parseQ(passText);
  if (!bestText) problems.push(i.system === "marks" ? "Enter the maximum marks." : "Enter the best achievable grade on your scale.");
  else if (!nmax) problems.push("The best achievable grade must be a number.");
  if (!passText) problems.push(i.system === "marks" ? "Enter the passing marks from your marksheet or regulations." : "Enter the lowest passing grade from your institution's grading scale. It differs between institutions, so it is never assumed.");
  else if (!nmin) problems.push("The lowest passing grade must be a number.");

  if (i.system !== "letter") {
    if (i.basis === "subjects" || i.system === "sgpa") {
      const rows = i.system === "sgpa" ? i.semesters.map((s) => ({ value: s.sgpa, credits: s.credits })) : i.subjects.map((s) => ({ value: s.grade, credits: s.credits }));
      const label = i.system === "sgpa" ? "Semester" : "Subject";
      if (i.system === "sgpa" && rows.length === 1 && !rows[0].credits.trim()) {
        // a single SGPA is converted as that semester's result only
        const v = parseQ(rows[0].value);
        if (!v) problems.push("Semester 1: enter the SGPA as a number.");
        else {
          nd = v;
          steps.push("One SGPA is converted as that semester's result only, not as a cumulative grade.");
        }
      } else {
        const w = weightedMean(rows, label);
        if (!w.ok) problems.push(...w.problems);
        else {
          nd = w.mean;
          steps.push(...w.steps);
          if (i.system === "sgpa") steps.push("The semesters are combined by their credits. A plain average of SGPAs is not used, because semesters can carry different credits.");
        }
      }
      original = `${nd ? roundQ(nd, 2) : "?"} (${i.system === "sgpa" ? "credit-weighted from SGPAs" : "credit-weighted subject grades"}) on a scale with best ${bestText || "?"}`;
    } else {
      const t = i.achieved.trim();
      if (!t) problems.push(i.system === "marks" ? "Enter the marks you obtained." : "Enter the grade you achieved, exactly as on your marksheet.");
      else {
        nd = parseQ(t);
        if (!nd) problems.push("The achieved grade must be a number (up to 4 decimals).");
      }
      original = i.system === "marks" ? `${t} / ${bestText} marks` : i.system === "percentage" ? `${t}%` : `${t} / ${bestText} (${GRADING_SYSTEM_LABEL[i.system]})`;
    }
  }

  if (problems.length || !nd || !nmax || !nmin) return { ok: false, status: "insufficient", problems, original: original || "Your grade" };
  const dirProblem = directionOf(i, nmax, nmin);
  if (dirProblem) return { ok: false, status: "invalid", problems: [dirProblem], original };
  const pos = between(nd, nmax, nmin, i.direction === "higher_better");
  if (pos === "beyond_best") return { ok: false, status: "invalid", problems: ["Your grade is better than the best achievable grade you entered. Check the scale."], original };
  if (pos === "failing") return { ok: false, status: "failing", problems: ["This grade is below the lowest passing grade you entered. A failing grade is not converted into a passing grade."], original };
  return { ok: true, grade: { nd, nmax, nmin, original, steps } };
}

// ---------------------------------------------------------------- methods

export type ResultStatus = "published_method" | "institution_specific" | "user_custom" | "insufficient" | "official_required";
export const RESULT_STATUS_LABEL: Record<ResultStatus, string> = {
  published_method: "Published-method reference estimate",
  institution_specific: "Institution-specific equivalency",
  user_custom: "User-supplied custom conversion",
  insufficient: "Insufficient information",
  official_required: "Official assessment required",
};

export type MethodSource = { organisation: string; title: string; url: string; verified: string };

export type ConversionMethod = {
  id: string;
  version: string;
  name: string;
  destination: string;
  sourceSystems: readonly GradingSystem[];
  targetSystem: string;
  levels: readonly QualificationLevel[];
  requiredInputs: string[];
  formula: string;
  jurisdiction: string;
  sources: MethodSource[];
  rounding: string;
  limitations: string[];
};

export type Conversion = {
  destination: string;
  methodId: string | null;
  methodVersion: string | null;
  methodName: string;
  status: ResultStatus;
  original: string;
  /** the converted value as stated by the method's own rounding rule */
  value: string | null;
  /** the unrounded mathematical result (shown for transparency) */
  exact: string | null;
  targetScale: string;
  steps: string[];
  sources: MethodSource[];
  limitations: string[];
  needed: string[];
};

const VERIFIED = "26 December 2026";

export const BAVARIAN: ConversionMethod = {
  id: "de-modified-bavarian",
  version: "kmk-1991-2013.1",
  name: "Modified Bavarian formula (KMK)",
  destination: "DE",
  sourceSystems: ["cgpa_10", "gpa_4", "gpa_other", "sgpa", "percentage", "marks", "letter", "custom_scale"],
  targetSystem: "German grade, 1.0 (best) to 4.0 (lowest pass)",
  levels: ["secondary", "diploma", "bachelor", "master", "other"],
  requiredInputs: ["Achieved grade (Nd)", "Best achievable grade (Nmax)", "Lowest passing grade (Nmin)"],
  formula: "German grade = 1 + 3 × (Nmax − Nd) / (Nmax − Nmin)",
  jurisdiction: "Germany — used by German universities and uni-assist as the standard conversion; each university's admission or examination regulations decide the official result.",
  sources: [
    {
      organisation: "Kultusministerkonferenz (KMK)",
      title: "Vereinbarung über die Festsetzung der Gesamtnote bei ausländischen Hochschulzugangszeugnissen (15.03.1991 i. d. F. 12.09.2013), §3 and Anlage",
      url: "https://www.kmk.org/fileadmin/Dateien/pdf/ZAB/Hochschulzugang_Beschluesse_der_KMK/GesNot05.pdf",
      verified: VERIFIED,
    },
    {
      organisation: "Technical University of Munich (TUM)",
      title: "Grade Conversion using the Bavarian Formula",
      url: "https://www.tum.de/en/studies/application/application-info-portal/grade-conversion-formula-for-grades-earned-outside-germany",
      verified: VERIFIED,
    },
  ],
  rounding: "KMK §3(1): the converted grade is set to one decimal place and not rounded (later decimals are cut). The unrounded result is shown as well.",
  limitations: [
    "A reference estimate, not an admission decision: TUM and other universities state that their results are not binding and that the degree programme's regulations govern the official conversion.",
    "The KMK resolution itself concerns school-leaving certificates; universities apply the same formula to degree grades under their own regulations, which may differ in detail.",
    "Nmax and Nmin must be the values for your own qualification (in Germany, the ZAB's assessment in anabin). Some universities adjust the formula for certain countries.",
    "The formula is linear. Letter and non-linear scales must first be expressed as numbers using your institution's published scale.",
  ],
};

export const CBSE_PERCENT: ConversionMethod = {
  id: "in-cbse-indicative-percentage",
  version: "cbse-cce.1",
  name: "CBSE indicative percentage (CGPA × 9.5)",
  destination: "IN",
  sourceSystems: ["cgpa_10"],
  targetSystem: "Indicative percentage of marks",
  levels: ["secondary"],
  requiredInputs: ["CBSE CGPA on the 10-point scale"],
  formula: "Indicative percentage = 9.5 × CGPA",
  jurisdiction: "India — only for CGPAs issued by CBSE under its grading scheme.",
  sources: [{ organisation: "Central Board of Secondary Education (CBSE)", title: "CBSE Annual Report 2013–14, p. 42: overall indicative percentage of marks = 9.5 × CGPA", url: "https://cbseacademic.nic.in/web_material/annualreport/2013-2014/files/basic-html/page42.html", verified: VERIFIED }],
  rounding: "Exact product; shown with two decimals.",
  limitations: ["Applies only to a CGPA issued by CBSE (Class IX–X under its CCE grading scheme). University CGPAs use each university's own published rule.", "CBSE calls this an indicative percentage, not marks actually obtained.", "Many institutions ask for the marks actually obtained instead; check what yours requires."],
};

export const METHODS: readonly ConversionMethod[] = [BAVARIAN, CBSE_PERCENT];

// ---------------------------------------------------------------- destinations

export type Destination = { code: string; name: string; methods: readonly string[]; officialBody: MethodSource | null; note: string };

const body = (organisation: string, title: string, url: string): MethodSource => ({ organisation, title, url, verified: VERIFIED });

/** The initial destination families plus an extensible registry; methods only where a verified one exists. */
export const DESTINATIONS: readonly Destination[] = [
  { code: "DE", name: "Germany", methods: [BAVARIAN.id], officialBody: body("KMK — Central Office for Foreign Education (ZAB)", "anabin: assessment of foreign qualifications", "https://anabin.kmk.org/"), note: "German universities convert with the modified Bavarian formula under their own regulations." },
  { code: "US", name: "United States", methods: [], officialBody: body("EducationUSA (U.S. Department of State)", "Credential evaluation guidance", "https://educationusa.state.gov/"), note: "There is no national 10-point to 4-point formula. Universities use their own rules or a credential evaluation; a US GPA needs your subject grades and credits and the evaluator's or university's grade table." },
  { code: "GB", name: "United Kingdom", methods: [], officialBody: body("UK ENIC", "UK national agency for international qualifications", "https://www.enic.org.uk/"), note: "Degree classifications are not percentages. UK universities publish their own equivalences for each country; no single conversion applies to every university." },
  { code: "CA", name: "Canada", methods: [], officialBody: body("World Education Services (WES)", "Credential evaluation", "https://www.wes.org/"), note: "Universities and provinces set their own rules; immigration uses designated educational credential assessments. No national formula." },
  { code: "AU", name: "Australia", methods: [], officialBody: null, note: "Universities publish their own country-specific entry equivalences; there is no national conversion formula." },
  { code: "IN", name: "India", methods: [CBSE_PERCENT.id], officialBody: body("Association of Indian Universities (AIU)", "Equivalence of foreign qualifications", "https://www.aiu.ac.in/"), note: "CGPA → percentage rules are set by each university or board. CBSE's ×9.5 applies only to CBSE CGPAs." },
  { code: "NL", name: "Netherlands", methods: [], officialBody: body("Nuffic", "Recognition and evaluation of foreign diplomas", "https://www.nuffic.nl/en"), note: "Dutch universities decide admission grades themselves; there is no national conversion of Indian grades." },
  { code: "FR", name: "France", methods: [], officialBody: body("France Éducation international (ENIC-NARIC France)", "Recognition of foreign diplomas", "https://www.france-education-international.fr/"), note: "French institutions assess foreign grades themselves; there is no national conversion to the /20 scale." },
  { code: "SE", name: "Sweden", methods: [], officialBody: body("Swedish Council for Higher Education (UHR)", "Recognition of foreign qualifications", "https://www.uhr.se/en/start/"), note: "Admission merit is assessed by UHR and the universities; no published formula for converting Indian grades." },
  { code: "DK", name: "Denmark", methods: [], officialBody: body("Danish Agency for Higher Education and Science", "Recognition of foreign qualifications", "https://ufm.dk/en"), note: "Conversions to the Danish 7-point scale are made in the official assessment and by the institutions." },
  { code: "IE", name: "Ireland", methods: [], officialBody: body("Quality and Qualifications Ireland (QQI)", "Recognition of foreign qualifications (NARIC Ireland)", "https://www.qqi.ie/"), note: "Irish universities publish their own entry equivalences by country; degree classes are not percentages." },
  { code: "NZ", name: "New Zealand", methods: [], officialBody: body("New Zealand Qualifications Authority (NZQA)", "International qualifications assessment", "https://www.nzqa.govt.nz/"), note: "Universities set their own entry equivalences; NZQA assesses qualifications officially." },
  // extensible registry: no verified method yet
  { code: "AT", name: "Austria", methods: [], officialBody: null, note: "No verified conversion method is recorded yet. Use your receiving institution's published rule." },
  { code: "CH", name: "Switzerland", methods: [], officialBody: null, note: "No verified conversion method is recorded yet. Use your receiving institution's published rule." },
  { code: "IT", name: "Italy", methods: [], officialBody: null, note: "No verified conversion method is recorded yet. Use your receiving institution's published rule." },
  { code: "ES", name: "Spain", methods: [], officialBody: null, note: "No verified conversion method is recorded yet. Use your receiving institution's published rule." },
  { code: "FI", name: "Finland", methods: [], officialBody: null, note: "No verified conversion method is recorded yet. Use your receiving institution's published rule." },
  { code: "NO", name: "Norway", methods: [], officialBody: null, note: "No verified conversion method is recorded yet. Use your receiving institution's published rule." },
  { code: "SG", name: "Singapore", methods: [], officialBody: null, note: "No verified conversion method is recorded yet. Use your receiving institution's published rule." },
  { code: "JP", name: "Japan", methods: [], officialBody: null, note: "No verified conversion method is recorded yet. Use your receiving institution's published rule." },
];

export const SOURCE_COUNTRIES: readonly { code: string; name: string }[] = [
  { code: "IN", name: "India" },
  ...DESTINATIONS.filter((d) => d.code !== "IN").map((d) => ({ code: d.code, name: d.name })),
  { code: "OTHER", name: "Another country" },
];

export function findDestination(code: string): Destination | undefined {
  return DESTINATIONS.find((d) => d.code === code);
}

// ---------------------------------------------------------------- running methods

function bavarian(g: LinearGrade): { exact: Q; value: string; steps: string[] } {
  const x = qAdd(q(ONE), qMul(q(BigInt(3)), qDiv(qSub(g.nmax, g.nd), qSub(g.nmax, g.nmin))));
  return {
    exact: x,
    value: truncQ(x, 1),
    steps: [
      `Nmax = ${roundQ(g.nmax, 4).replace(/\.?0+$/, "")}, Nmin = ${roundQ(g.nmin, 4).replace(/\.?0+$/, "")}, Nd = ${roundQ(g.nd, 4).replace(/\.?0+$/, "")}`,
      `1 + 3 × (${roundQ(g.nmax, 4).replace(/\.?0+$/, "")} − ${roundQ(g.nd, 4).replace(/\.?0+$/, "")}) / (${roundQ(g.nmax, 4).replace(/\.?0+$/, "")} − ${roundQ(g.nmin, 4).replace(/\.?0+$/, "")}) = ${roundQ(x, 4)}`,
      `One decimal, not rounded (KMK §3(1)): ${truncQ(x, 1)}`,
    ],
  };
}

function applyCustom(c: CustomConversion, g: LinearGrade, i: GradeInputs): Conversion {
  const base: Omit<Conversion, "status" | "value" | "exact" | "steps" | "needed"> = {
    destination: c.destination,
    methodId: "custom",
    methodVersion: null,
    methodName: c.institution.trim() ? `${c.institution.trim()} — your entered conversion` : "Your entered conversion",
    original: g.original,
    targetScale: c.targetScale.trim() || "Receiving institution's scale",
    sources: /^https:\/\/\S+$/.test(c.sourceUrl.trim()) ? [{ organisation: c.institution.trim() || "Receiving institution", title: "Published conversion (entered by you)", url: c.sourceUrl.trim(), verified: "Not verified by Nextwise" }] : [],
    limitations: ["Entered by you. Nextwise has not checked it against the institution's page.", "Use it only for the institution that published it."],
  };
  const status: ResultStatus = base.sources.length && c.institution.trim() ? "institution_specific" : "user_custom";
  if (c.kind === "linear") {
    const a = parseQ(c.a.replace(/^-/, ""));
    const b = parseQ(c.b.replace(/^-/, ""));
    if (!a || !b) return { ...base, status: "insufficient", value: null, exact: null, steps: [], needed: ["Enter both numbers of the published formula (target = a × grade + b)."] };
    const aq = c.a.trim().startsWith("-") ? q(-a.n, a.d) : a;
    const bq = c.b.trim().startsWith("-") ? q(-b.n, b.d) : b;
    const v = qAdd(qMul(aq, g.nd), bq);
    return { ...base, status, value: roundQ(v, 2), exact: roundQ(v, 4), steps: [`${c.a.trim()} × ${roundQ(g.nd, 4)} + ${c.b.trim()} = ${roundQ(v, 4)}`], needed: [] };
  }
  const rows = c.table.map((r) => ({ from: parseQ(r.from), to: r.to.trim(), raw: r.from.trim() })).filter((r) => r.from && r.to);
  if (!rows.length) return { ...base, status: "insufficient", value: null, exact: null, steps: [], needed: ["Enter the institution's table: each source grade threshold and its equivalent."] };
  const higher = i.direction === "higher_better";
  const sorted = [...rows].sort((x, y) => (higher ? qCmp(y.from!, x.from!) : qCmp(x.from!, y.from!)));
  const hit = sorted.find((r) => (higher ? qCmp(g.nd, r.from!) >= 0 : qCmp(g.nd, r.from!) <= 0));
  if (!hit) return { ...base, status: "insufficient", value: null, exact: null, steps: [], needed: ["Your grade is outside every row of the table you entered."] };
  return { ...base, status, value: hit.to, exact: null, steps: [`${roundQ(g.nd, 2)} is ${higher ? "at or above" : "at or below"} ${hit.raw} → ${hit.to}`], needed: [] };
}

/** Converts for one destination. Never invents a method: no verified method and no custom conversion → official assessment required. */
export function convertFor(dest: string, i: GradeInputs, n: Normalised = normalise(i)): Conversion[] {
  const d = findDestination(dest);
  const out: Conversion[] = [];
  const officialSources = d?.officialBody ? [d.officialBody] : [];
  if (!n.ok) {
    return [{ destination: dest, methodId: null, methodVersion: null, methodName: n.status === "failing" ? "Not converted" : "Not converted yet", status: n.status === "insufficient" ? "insufficient" : n.status === "failing" ? "official_required" : "insufficient", original: n.original, value: null, exact: null, targetScale: "", steps: [], sources: officialSources, limitations: [], needed: n.problems }];
  }
  const g = n.grade;
  for (const id of d?.methods ?? []) {
    const m = METHODS.find((x) => x.id === id)!;
    if (!m.sourceSystems.includes(i.system) || !m.levels.includes(i.level)) continue;
    if (m.id === BAVARIAN.id) {
      const r = bavarian(g);
      out.push({ destination: dest, methodId: m.id, methodVersion: m.version, methodName: m.name, status: "published_method", original: g.original, value: r.value, exact: roundQ(r.exact, 2), targetScale: m.targetSystem, steps: [...g.steps, ...r.steps], sources: m.sources, limitations: m.limitations, needed: [] });
    }
    if (m.id === CBSE_PERCENT.id) {
      if (i.country !== "IN" || i.board !== "cbse" || i.basis !== "overall") continue;
      const v = qMul(g.nd, q(BigInt(95), TEN));
      out.push({ destination: dest, methodId: m.id, methodVersion: m.version, methodName: m.name, status: "published_method", original: g.original, value: `${roundQ(v, 2)}%`, exact: roundQ(v, 4), targetScale: m.targetSystem, steps: [`9.5 × ${roundQ(g.nd, 2)} = ${roundQ(v, 2)}`], sources: m.sources, limitations: m.limitations, needed: [] });
    }
  }
  // the student's own institution's published CGPA → percentage formula (India only)
  if (dest === "IN" && i.institutionFormula.a.trim() && i.system !== "percentage") {
    out.push(applyCustom({ id: "inst", destination: "IN", kind: "linear", a: i.institutionFormula.a, b: i.institutionFormula.b || "0", table: [], targetScale: "Percentage (your institution's published rule)", institution: i.institution, sourceUrl: i.institutionFormula.sourceUrl }, g, i));
  }
  for (const c of i.custom.filter((x) => x.destination === dest)) out.push(applyCustom(c, g, i));
  if (!out.length) {
    out.push({
      destination: dest,
      methodId: null,
      methodVersion: null,
      methodName: "No verified conversion method",
      status: "official_required",
      original: g.original,
      value: null,
      exact: null,
      targetScale: "",
      steps: [],
      sources: officialSources,
      limitations: [],
      needed: [d?.note ?? "No verified method is recorded for this destination.", "If your receiving institution publishes a conversion table or formula, you can enter it below with its link."],
    });
  }
  return out;
}

export function convertAll(i: GradeInputs): Conversion[] {
  const n = normalise(i);
  return i.destinations.slice(0, 6).flatMap((d) => convertFor(d, i, n));
}

// ---------------------------------------------------------------- drafts

const str = (v: unknown, max = 120) => (typeof v === "string" ? v.slice(0, max) : "");
const pick = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T => (typeof v === "string" && (allowed as readonly string[]).includes(v) ? (v as T) : fallback);
const rowsOf = <T>(v: unknown, max: number, f: (r: Record<string, unknown>) => T): T[] => (Array.isArray(v) ? v.slice(0, max).filter((r) => r && typeof r === "object").map((r) => f(r as Record<string, unknown>)) : []);

export function parseGradeInputs(raw: unknown): GradeInputs | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const codes = DESTINATIONS.map((d) => d.code);
  const f = (r.institutionFormula && typeof r.institutionFormula === "object" ? r.institutionFormula : {}) as Record<string, unknown>;
  return {
    country: SOURCE_COUNTRIES.some((c) => c.code === r.country) ? (r.country as string) : "IN",
    institution: str(r.institution),
    board: pick(r.board, ["", "cbse", "other"] as const, ""),
    level: pick(r.level, ["secondary", "diploma", "bachelor", "master", "other"] as const, "bachelor"),
    system: pick(r.system, Object.keys(GRADING_SYSTEM_LABEL) as GradingSystem[], "cgpa_10"),
    achieved: str(r.achieved, 12),
    best: str(r.best, 12),
    lowestPass: str(r.lowestPass, 12),
    maxMarks: str(r.maxMarks, 12),
    passMarks: str(r.passMarks, 12),
    direction: pick(r.direction, ["higher_better", "lower_better"] as const, "higher_better"),
    basis: pick(r.basis, ["overall", "subjects"] as const, "overall"),
    semesters: rowsOf(r.semesters, 16, (x) => ({ id: str(x.id, 40), label: str(x.label, 40), sgpa: str(x.sgpa, 12), credits: str(x.credits, 12) })),
    subjects: rowsOf(r.subjects, 80, (x) => ({ id: str(x.id, 40), name: str(x.name, 80), grade: str(x.grade, 12), credits: str(x.credits, 12) })),
    letterScale: rowsOf(r.letterScale, 20, (x) => ({ id: str(x.id, 40), letter: str(x.letter, 6), value: str(x.value, 12) })),
    letterAchieved: str(r.letterAchieved, 6),
    classification: str(r.classification, 80),
    destinations: Array.isArray(r.destinations) ? [...new Set(r.destinations.filter((x): x is string => typeof x === "string" && codes.includes(x)))].slice(0, 6) : ["DE"],
    custom: rowsOf(r.custom, 12, (x) => ({
      id: str(x.id, 40),
      destination: codes.includes(x.destination as string) ? (x.destination as string) : "DE",
      kind: pick(x.kind, ["linear", "table"] as const, "linear"),
      a: str(x.a, 12),
      b: str(x.b, 12),
      table: rowsOf(x.table, 20, (t) => ({ id: str(t.id, 40), from: str(t.from, 12), to: str(t.to, 20) })),
      targetScale: str(x.targetScale, 60),
      institution: str(x.institution, 120),
      sourceUrl: str(x.sourceUrl, 300),
    })),
    institutionFormula: { a: str(f.a, 12), b: str(f.b, 12), sourceUrl: str(f.sourceUrl, 300) },
  };
}

// ---------------------------------------------------------------- Academic Profile import and Eligibility hand-off

export type AcademicQualificationLike = { title: string; institution: string; country: string; level: string; scale: string; grade: string; scaleMax: string };

/** Maps one Academic Profile qualification into converter inputs. The profile itself is never changed. */
export function fromAcademicQualification(qual: AcademicQualificationLike, base: GradeInputs): GradeInputs {
  const system: GradingSystem = qual.scale === "percentage" ? "percentage" : qual.scale === "cgpa_10" ? "cgpa_10" : qual.scale === "cgpa_4" ? "gpa_4" : qual.scale === "cgpa_other" ? "gpa_other" : "classification";
  const level: QualificationLevel = qual.level === "class_10" || qual.level === "class_12" ? "secondary" : qual.level === "diploma" ? "diploma" : qual.level === "bachelors" ? "bachelor" : qual.level === "masters" ? "master" : "other";
  const country = /india/i.test(qual.country) ? "IN" : (SOURCE_COUNTRIES.find((c) => c.name.toLowerCase() === qual.country.trim().toLowerCase())?.code ?? "OTHER");
  return { ...base, institution: qual.institution.slice(0, 120), level, system, achieved: system === "classification" ? "" : qual.grade.slice(0, 12), best: system === "gpa_other" ? qual.scaleMax.slice(0, 12) : "", lowestPass: "", basis: "overall", classification: system === "classification" ? qual.grade.slice(0, 80) : "", country };
}

export const ELIGIBILITY_HANDOFF_KEY = "nextwise.free-tools.grade-handoff.v1";

/** What the Eligibility Pre-Check may use: the original grade and method always travel with the estimate. */
export type GradeHandoff = { scale: "german"; value: string; exact: string; original: string; methodId: string; methodVersion: string; methodName: string; sourceUrl: string; createdOn: string };

export function handoffFrom(c: Conversion, createdOn: string): GradeHandoff | null {
  if (c.methodId !== BAVARIAN.id || !c.value || !c.exact || !c.methodVersion) return null;
  return { scale: "german", value: c.value, exact: c.exact, original: c.original, methodId: c.methodId, methodVersion: c.methodVersion, methodName: c.methodName, sourceUrl: BAVARIAN.sources[0].url, createdOn };
}

export function parseHandoff(raw: unknown): GradeHandoff | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (r.scale !== "german" || r.methodId !== BAVARIAN.id) return null;
  if (typeof r.value !== "string" || !/^[1-4]\.\d$/.test(r.value)) return null;
  return { scale: "german", value: r.value, exact: str(r.exact, 12), original: str(r.original, 200), methodId: BAVARIAN.id, methodVersion: str(r.methodVersion, 40), methodName: str(r.methodName, 120), sourceUrl: BAVARIAN.sources[0].url, createdOn: str(r.createdOn, 40) };
}

/** Plain-text result for "Copy result". */
export function resultText(list: Conversion[]): string {
  const lines: string[] = [];
  for (const c of list) {
    const d = findDestination(c.destination)?.name ?? c.destination;
    lines.push(`${d}: ${c.value ? `${c.value} (${c.targetScale})` : RESULT_STATUS_LABEL[c.status]}`);
    lines.push(`  Original: ${c.original}`);
    lines.push(`  Method: ${c.methodName}${c.methodVersion ? ` [${c.methodVersion}]` : ""} — ${RESULT_STATUS_LABEL[c.status]}`);
    for (const s of c.steps) lines.push(`  ${s}`);
    for (const s of c.sources) lines.push(`  Source: ${s.organisation} — ${s.url} (checked ${s.verified})`);
    for (const n of c.needed) lines.push(`  Needed: ${n}`);
  }
  lines.push("Estimates only — not an admission decision. Confirm with the receiving institution.");
  return lines.join("\n");
}
