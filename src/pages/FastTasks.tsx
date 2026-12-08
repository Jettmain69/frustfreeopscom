import { AppLayout } from "@/components/app/AppLayout";
import { Navigate } from "react-router-dom";
import { TaskBoard } from "@/components/app/TaskBoard";
import { useAuth } from "@/contexts/auth-context";

const FastTasks = () => {
  const { role, teamRole, loading } = useAuth();
  // Dashtask is hidden from clients; only the team sees it from a client account.
  if (!loading && role === "client" && !teamRole) return <Navigate to="/dashboard" replace />;
  return (
  <AppLayout eyebrow="Dashtask (Fast)" title="Urgent Tasks" description="Tasks with a deadline under 24 hours from posting, and tasks the client tagged Dashtask/Urgent. They are listed only here, never on Home.">
    <TaskBoard fast />
  </AppLayout>
  );
};
export default FastTasks;
