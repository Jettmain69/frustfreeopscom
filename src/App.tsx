import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Index from "./pages/Index";
import Scaling from "./pages/Scaling";
import BookCall from "./pages/BookCall";
import About from "./pages/About";
import NotFound from "./pages/NotFound";
import { ExitIntentPopup } from "./components/ExitIntentPopup";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Index />} />
        <Route path="/scaling" element={<Scaling />} />
        <Route path="/about" element={<About />} />
        <Route path="/book-call" element={<BookCall />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
        <ExitIntentPopup />
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
