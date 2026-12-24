/**
 * General, official application guidance for the six launch destinations,
 * for applicants applying from India. Every item names the official page it
 * comes from. Checked 24 December 2026.
 *
 * This is general guidance, not a university's requirements: what a specific
 * programme asks for is added by the student from that programme's own page,
 * with its link and the date they checked it.
 */

export const GUIDANCE_CHECKED_ON = "24 December 2026";

export type ChecklistCountry = "DE" | "NL" | "IE" | "FR" | "SE" | "DK";
export type ChecklistStage = "prepare" | "apply" | "offer" | "visa" | "depart";

export const STAGE_LABELS: Record<ChecklistStage, string> = {
  prepare: "Prepare documents",
  apply: "Apply",
  offer: "After an offer",
  visa: "Visa / residence permit",
  depart: "Before you travel",
};
export const STAGE_ORDER: ChecklistStage[] = ["prepare", "apply", "offer", "visa", "depart"];

export type Source = { label: string; url: string };
export type Applicability = { indianQualification?: boolean; nonEu?: boolean; degree?: ("bachelors" | "masters" | "phd")[] };

export type GuidanceItem = {
  id: string;
  stage: ChecklistStage;
  text: string;
  /** "required": official sources say every applicant in this group needs it. "potential": many programmes or cases need it — check yours. */
  requirement: "required" | "potential";
  note?: string;
  /** Official page this comes from. General preparation steps have none and are labelled as such. */
  source?: Source;
  when?: Applicability;
  /** Suggested timing relative to the application deadline or intake, in weeks (an estimate, labelled as such). */
  suggestWeeksBefore?: { anchor: "deadline" | "intake"; weeks: number };
};

const S = {
  apsIndia: { label: "APS India — Academic Evaluation Centre", url: "https://aps-india.de/" },
  uniAssist: { label: "uni-assist — How to apply", url: "https://www.uni-assist.de/en/" },
  uniAssistFaq: { label: "uni-assist — FAQ: get information", url: "https://uni-assist.de/en/faqs/get-information/" },
  deVisa: { label: "German Missions in India — Checklist for a national visa (student)", url: "https://india.diplo.de/in-en/service/-/2552164" },
  deFunds: { label: "Federal Foreign Office — Blocked account", url: "https://www.auswaertiges-amt.de/en/sperrkonto/388600" },
  studielink: { label: "Studielink — Dutch higher-education applications", url: "https://www.studielink.nl/" },
  studyInNl: { label: "Study in NL (Nuffic)", url: "https://www.studyinnl.org/" },
  ind: { label: "IND — Required amounts for study", url: "https://ind.nl/en/pages/required-amounts-income-requirement.aspx" },
  iua: { label: "Irish Universities Association — Applying from outside the EU", url: "https://www.iua.ie/?p=562" },
  ieVisa: { label: "Irish Immigration Service — How to apply for a long-term study visa", url: "https://www.irishimmigration.ie/coming-to-study-in-ireland/what-are-my-study-visa-options/how-to-apply-for-long-term-study-visa/" },
  ieFunds: { label: "Irish Immigration Service — Information on student finances", url: "https://www.irishimmigration.ie/coming-to-study-in-ireland/what-are-my-study-options/a-fee-paying-private-primary-or-secondary-school/information-on-student-finances/" },
  ieRegister: { label: "UCD Global — Student immigration (registration after arrival)", url: "https://www.ucd.ie/global/study-at-ucd/studentimmigration/" },
  ieInsurance: { label: "DCU — Student visa and immigration (private health insurance)", url: "https://www.dcu.ie/global/student-visa-and-immigration-information" },
  campusFranceIndia: { label: "Campus France India — Études en France procedure", url: "https://www.inde.campusfrance.org/node/15" },
  frVisa: { label: "Service-Public — Foreign student: long-stay visa", url: "https://www.justice.fr/fiche/etudiant-etranger-france-visa-long-sejour-titre-sejour" },
  uhr: { label: "University Admissions in Sweden", url: "https://www.universityadmissions.se/en/" },
  uhrFee: { label: "University Admissions in Sweden — Paying your application fee", url: "https://universityadmissions.se/en/apply-to-masters/pay-your-application-fee-non-eueea-masters/" },
  migrationsverket: { label: "Migrationsverket — Residence permit for higher education", url: "https://www.migrationsverket.se/en/you-want-to-apply/study/first--or-second-cycle-studies.html" },
  optagelse: { label: "optagelse.dk — Danish bachelor's applications", url: "https://www.optagelse.dk/" },
  studyInDk: { label: "Study in Denmark", url: "https://studyindenmark.dk/" },
  siri: { label: "New to Denmark (SIRI) — Self-support", url: "https://nyidanmark.dk/en-GB/Words-and-concepts/SIRI/Self-support---SIRI" },
} as const satisfies Record<string, Source>;

/** General preparation steps for every destination. They have no official source of their own and are labelled "General preparation". */
function common(): GuidanceItem[] {
  return [
    { id: "passport", stage: "prepare", text: "Check your passport is valid for the whole of your first year abroad", requirement: "required", note: "Renewing a passport can take weeks — start now if it expires soon.", suggestWeeksBefore: { anchor: "deadline", weeks: 12 } },
    { id: "transcripts", stage: "prepare", text: "Collect transcripts / marksheets and certificates for every qualification", requirement: "required", suggestWeeksBefore: { anchor: "deadline", weeks: 10 } },
    { id: "english", stage: "prepare", text: "Take an English test accepted by your programme (or get the waiver it accepts)", requirement: "potential", note: "Which tests and scores are accepted is set by each programme.", suggestWeeksBefore: { anchor: "deadline", weeks: 8 } },
    { id: "cv", stage: "prepare", text: "Prepare your CV", requirement: "potential" },
    { id: "motivation", stage: "prepare", text: "Write your statement of purpose / motivation letter", requirement: "potential", suggestWeeksBefore: { anchor: "deadline", weeks: 4 } },
    { id: "references", stage: "prepare", text: "Ask for letters of recommendation", requirement: "potential", note: "Give referees at least a few weeks.", suggestWeeksBefore: { anchor: "deadline", weeks: 6 } },
    { id: "offer", stage: "offer", text: "Accept your offer and meet any conditions in it by the stated date", requirement: "required" },
  ];
}

export const COUNTRY_GUIDANCE: Record<ChecklistCountry, { name: string; overview: string; items: GuidanceItem[] }> = {
  DE: {
    name: "Germany",
    overview: "Depending on the programme you apply directly to the university or through uni-assist. Applicants with Indian qualifications need an APS certificate. The student visa is a national (D) visa.",
    items: [
      ...common(),
      { id: "DE-aps", stage: "prepare", text: "Apply for the APS certificate (Academic Evaluation Centre, New Delhi)", requirement: "required", when: { indianQualification: true }, note: "Required for applicants with Indian school or university qualifications. It can take several weeks — apply early.", source: S.apsIndia, suggestWeeksBefore: { anchor: "deadline", weeks: 12 } },
      { id: "DE-route", stage: "apply", text: "Check whether your programme takes applications through uni-assist or directly", requirement: "required", note: "The university tells you which route applies.", source: S.uniAssistFaq },
      { id: "DE-uniassist", stage: "apply", text: "Submit your application through uni-assist (if your programme uses it)", requirement: "potential", source: S.uniAssist },
      { id: "DE-funds", stage: "visa", text: "Show proof of funds for the visa — commonly a blocked account (Sperrkonto)", requirement: "required", when: { nonEu: true }, note: "The amount is set by the German government; see the Cost Calculator for the current figure.", source: S.deFunds },
      { id: "DE-visa", stage: "visa", text: "Apply for a German national (D) visa for study at the German mission responsible for you", requirement: "required", when: { nonEu: true }, note: "Follow the current checklist of the German Missions in India; processing can take months.", source: S.deVisa, suggestWeeksBefore: { anchor: "intake", weeks: 12 } },
      { id: "DE-insurance", stage: "visa", text: "Arrange health insurance that the visa checklist accepts", requirement: "required", when: { nonEu: true }, source: S.deVisa },
    ],
  },
  NL: {
    name: "the Netherlands",
    overview: "You register through Studielink and then follow your university's own steps. For non-EU students the university applies to the IND for the residence permit as your sponsor.",
    items: [
      ...common(),
      { id: "NL-studielink", stage: "apply", text: "Register for your programme in Studielink", requirement: "required", note: "Then complete any steps in your university's own portal.", source: S.studielink },
      { id: "NL-university", stage: "apply", text: "Upload documents and pay any application fee in the university's portal", requirement: "potential", source: S.studyInNl },
      { id: "NL-funds", stage: "visa", text: "Provide proof of funds to your university for the residence permit", requirement: "required", when: { nonEu: true }, note: "The IND sets the monthly amount; the university tells you how to show it.", source: S.ind },
      { id: "NL-permit", stage: "visa", text: "Let your university submit your MVV / residence permit application to the IND and supply what it asks for", requirement: "required", when: { nonEu: true }, source: S.ind, suggestWeeksBefore: { anchor: "intake", weeks: 12 } },
    ],
  },
  IE: {
    name: "Ireland",
    overview: "Students from outside the EU apply directly to their chosen university. Indian nationals need a long-term (D) study visa, applied for online through AVATS.",
    items: [
      ...common(),
      { id: "IE-apply", stage: "apply", text: "Apply directly to the university through its own application portal", requirement: "required", when: { nonEu: true }, source: S.iua },
      { id: "IE-funds", stage: "visa", text: "Prepare evidence of funds for the study visa", requirement: "required", when: { nonEu: true }, source: S.ieFunds },
      { id: "IE-insurance", stage: "visa", text: "Buy private health insurance valid in Ireland from the day you arrive", requirement: "required", when: { nonEu: true }, source: S.ieInsurance },
      { id: "IE-visa", stage: "visa", text: "Apply online (AVATS) for a long-term study visa — no earlier than 3 months before you travel", requirement: "required", when: { nonEu: true }, source: S.ieVisa, suggestWeeksBefore: { anchor: "intake", weeks: 12 } },
      { id: "IE-register", stage: "depart", text: "After arrival, register your immigration permission (stays over 90 days)", requirement: "required", when: { nonEu: true }, source: S.ieRegister },
    ],
  },
  FR: {
    name: "France",
    overview: "Indian students apply through Campus France's Études en France procedure, which also leads to the long-stay student visa (VLS-TS).",
    items: [
      ...common(),
      { id: "FR-eef", stage: "apply", text: "Create your Études en France file with Campus France India and complete the procedure", requirement: "required", when: { nonEu: true }, note: "Mandatory for Indian students; it includes an interview.", source: S.campusFranceIndia },
      { id: "FR-funds", stage: "visa", text: "Prepare proof of funds for the long-stay student visa", requirement: "required", when: { nonEu: true }, source: S.frVisa },
      { id: "FR-visa", stage: "visa", text: "Apply for the long-stay student visa (VLS-TS) and validate it online after arrival", requirement: "required", when: { nonEu: true }, source: S.frVisa, suggestWeeksBefore: { anchor: "intake", weeks: 10 } },
    ],
  },
  SE: {
    name: "Sweden",
    overview: "Most programmes are applied to through University Admissions in Sweden (one national portal). Non-EU applicants pay an application fee of SEK 900 per semester, and need a residence permit from Migrationsverket.",
    items: [
      ...common(),
      { id: "SE-apply", stage: "apply", text: "Apply and upload your documents at universityadmissions.se by the document deadline", requirement: "required", source: S.uhr },
      { id: "SE-fee", stage: "apply", text: "Pay the SEK 900 application fee by the fee deadline", requirement: "required", when: { nonEu: true }, note: "Your application is not reviewed until the fee is paid.", source: S.uhrFee },
      { id: "SE-permit", stage: "visa", text: "Apply to Migrationsverket for a residence permit for studies", requirement: "required", when: { nonEu: true }, source: S.migrationsverket, suggestWeeksBefore: { anchor: "intake", weeks: 12 } },
      { id: "SE-funds", stage: "visa", text: "Show you can support yourself for the permit period", requirement: "required", when: { nonEu: true }, source: S.migrationsverket },
    ],
  },
  DK: {
    name: "Denmark",
    overview: "Bachelor's programmes are applied to through optagelse.dk; master's programmes usually directly to the university. Non-EU students need a residence permit (ST1) from SIRI.",
    items: [
      ...common(),
      { id: "DK-optagelse", stage: "apply", text: "Apply through optagelse.dk (bachelor's)", requirement: "required", when: { degree: ["bachelors"] }, note: "The national deadline for non-EU applicants is usually 15 March, 12:00 CET — confirm it on optagelse.dk.", source: S.optagelse },
      { id: "DK-direct", stage: "apply", text: "Apply directly to the university (master's and PhD)", requirement: "required", when: { degree: ["masters", "phd"] }, source: S.studyInDk },
      { id: "DK-permit", stage: "visa", text: "Apply to SIRI for a residence permit for studies (ST1)", requirement: "required", when: { nonEu: true }, source: S.siri, suggestWeeksBefore: { anchor: "intake", weeks: 12 } },
      { id: "DK-funds", stage: "visa", text: "Document that you can support yourself, if SIRI asks for it in your case", requirement: "potential", when: { nonEu: true }, source: S.siri },
    ],
  },
};
