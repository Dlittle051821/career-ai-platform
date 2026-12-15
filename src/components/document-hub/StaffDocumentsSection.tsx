import { getStudentDocumentHubForStaff } from "@/lib/supabase/document-hub";
import { staffDocumentHubEnabled } from "@/lib/document-hub/feature";
import { hasPermission } from "@/lib/admin/permissions";
import { APPLICATION_STAGE_LABELS, type AdminRole } from "@/types/admin";
import { StaffDocumentsPanel, type StaffApplicationOption } from "./StaffDocumentsPanel";

/**
 * Document Hub panel for a staff student page (Counsellor Studio case page and Admin student page). Renders nothing
 * when the Hub is off, when the role lacks "student-documents:read", or when the database refuses access (an
 * unassigned or inactive counsellor) — the database is the authority; this only decides presentation.
 */
export async function StaffDocumentsSection({ role, studentId, studentName, applications }: {
  role: AdminRole | null | undefined;
  studentId: string;
  studentName: string;
  applications: { id: string; universityId: string | null; universityName: string | null; courseName: string | null; stage: string }[];
}) {
  if (!staffDocumentHubEnabled() || !hasPermission(role, "student-documents:read")) return null;
  const snapshot = await getStudentDocumentHubForStaff(studentId);
  if (!snapshot) return null;
  const options: StaffApplicationOption[] = applications.map((a) => ({
    id: a.id,
    universityId: a.universityId,
    universityName: a.universityName,
    programmeName: a.courseName,
    stageLabel: (APPLICATION_STAGE_LABELS as Record<string, string>)[a.stage] ?? a.stage,
  }));
  return (
    <StaffDocumentsPanel
      studentId={studentId}
      studentName={studentName}
      snapshot={snapshot}
      applications={options}
      canReview={hasPermission(role, "student-documents:review")}
      canShare={hasPermission(role, "student-documents:share")}
      canWithdraw={role === "super_admin" || role === "admin"}
    />
  );
}
