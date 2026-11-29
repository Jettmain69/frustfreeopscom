import { AppLayout } from "@/components/app/AppLayout";
import { TaskBoard } from "@/components/app/TaskBoard";

const Home = () => (
  <AppLayout eyebrow="Marketplace" title="Open Tasks" description="Every open task on the marketplace, newest first.">
    <TaskBoard />
  </AppLayout>
);
export default Home;
