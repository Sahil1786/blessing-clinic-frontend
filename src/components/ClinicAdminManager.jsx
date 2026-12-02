import ClinicClassesAdmin from "./ClinicClassesAdmin";
import ClinicRegistrationsAdmin from "./ClinicRegistrationsAdmin";
import ClinicSessionsAdmin from "./ClinicSessionsAdmin";

export default function ClinicAdminManager({ section }) {
  if (section === "classes") return <ClinicClassesAdmin />;
  if (section === "registrations") return <ClinicRegistrationsAdmin />;
  return <ClinicSessionsAdmin />;
}
