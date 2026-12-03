import { AppLayout } from "@/components/app/AppLayout";
import { TaskBoard } from "@/components/app/TaskBoard";

const FastTasks = () => (
  <AppLayout eyebrow="Dashtask (Fast)" title="Urgent Tasks" description="Tasks with a deadline under 24 hours from posting, and tasks the client tagged Dashtask/Urgent. They are listed only here, never on Home.">
    <TaskBoard fast />
  </AppLayout>
);
export default FastTasks;
