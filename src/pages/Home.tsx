import { AppLayout } from "@/components/app/AppLayout";
import { TaskBoard } from "@/components/app/TaskBoard";
import { ComingSoonRoadmap } from "@/components/tasks/ComingSoon";
import { useAuth } from "@/contexts/auth-context";
import { useHighValueEnabled } from "@/hooks/use-feature-flags";

const Home = () => {
  const { role } = useAuth();
  const highValueEnabled = useHighValueEnabled();
  return (
    <AppLayout eyebrow="Marketplace" title="Explore Open Tasks" description="Every open task on the marketplace. Search, filter and sort to find the right one.">
      <TaskBoard />
      <ComingSoonRoadmap highValueEnabled={highValueEnabled} role={role} />
    </AppLayout>
  );
};
export default Home;
