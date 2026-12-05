import { AppLayout } from "@/components/app/AppLayout";
import { Navigate } from "react-router-dom";
import { TaskBoard } from "@/components/app/TaskBoard";
import { ComingSoonRoadmap } from "@/components/tasks/ComingSoon";
import { FeaturedQuotes } from "@/components/tasks/FeaturedQuotes";
import { useAuth } from "@/contexts/auth-context";
import { useHighValueEnabled } from "@/hooks/use-feature-flags";

const Home = () => {
  const { role } = useAuth();
  const highValueEnabled = useHighValueEnabled();
  // Clients have no Home section: their starting point is Tasks (owner's rule).
  if (role === "client") return <Navigate to="/dashboard" replace />;
  return (
    <AppLayout eyebrow="Marketplace" title="Explore Open Tasks" description="Every open task on the marketplace, row by row. Search, filter and sort to find the right one." aside={<ComingSoonRoadmap highValueEnabled={highValueEnabled} role={role} />}>
      <FeaturedQuotes />
      <TaskBoard />
    </AppLayout>
  );
};
export default Home;
