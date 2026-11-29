import { AppLayout } from "@/components/app/AppLayout";
import { TaskBoard } from "@/components/app/TaskBoard";

const FastTasks = () => (
  <AppLayout eyebrow="Dashtask (Fast)" title="Urgent Tasks" description="Tasks whose deadline is within 24 hours of being posted.">
    <TaskBoard fast />
  </AppLayout>
);
export default FastTasks;
