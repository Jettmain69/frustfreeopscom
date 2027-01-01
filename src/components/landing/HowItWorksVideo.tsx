import { useRef, useState } from "react";
import { Play, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import explainerVideo from "@/assets/frustfreeops-how-it-works.mp4.asset.json";
import explainerPoster from "@/assets/frustfreeops-how-it-works-poster.jpg.asset.json";

export const HowItWorksVideo = () => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);
  const [started, setStarted] = useState(false);
  const [playError, setPlayError] = useState(false);

  const startVideo = async () => {
    const video = videoRef.current;
    if (!video) return;
    setPlayError(false);
    if (!video.getAttribute("src")) video.src = explainerVideo.url;
    try {
      await video.play();
      setStarted(true);
    } catch {
      setPlayError(true);
    }
  };

  const toggleSound = () => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    setMuted(video.muted);
  };

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-4 text-center">
        <p className="text-sm font-semibold uppercase tracking-wide text-primary">Watch the 45-second overview</p>
        <p className="mt-2 text-sm text-muted-foreground">Sound is off by default. Use Unmute to hear the narration.</p>
      </div>
      <div className="relative overflow-hidden rounded-xl border border-primary/25 bg-black shadow-lg shadow-background/30">
        <video
          ref={videoRef}
          className="aspect-video w-full"
          poster={explainerPoster.url}
          controls={started}
          controlsList="nodownload noplaybackrate"
          disablePictureInPicture
          disableRemotePlayback
          playsInline
          preload="none"
          muted={muted}
          onVolumeChange={event => setMuted(event.currentTarget.muted)}
          onContextMenu={event => event.preventDefault()}
          onDragStart={event => event.preventDefault()}
          aria-label="How FrustFreeOps works explainer video"
        >
          Your browser does not support embedded video.
        </video>
        {!started && <button
          type="button"
          onClick={startVideo}
          aria-label="Play 45-second overview"
          className="group absolute inset-0 flex flex-col items-center justify-center gap-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-primary"
        >
          <span className="flex h-16 w-16 items-center justify-center rounded-full border border-primary/50 bg-primary text-primary-foreground shadow-xl transition-transform group-hover:scale-105 sm:h-20 sm:w-20"><Play className="h-7 w-7 fill-current sm:h-8 sm:w-8" aria-hidden="true" /></span>
          <span className="rounded-full border border-primary/25 bg-background/95 px-4 py-1.5 text-sm font-semibold text-foreground">45 seconds</span>
        </button>}
        <Button
          type="button"
          size="sm"
          variant="secondary"
          className="absolute right-3 top-3 gap-2 border border-border bg-background/90 text-foreground shadow-lg backdrop-blur-md hover:bg-background"
          onClick={toggleSound}
          aria-label={muted ? "Unmute explainer video" : "Mute explainer video"}
          aria-pressed={!muted}
        >
          {muted ? <VolumeX className="h-4 w-4" aria-hidden="true" /> : <Volume2 className="h-4 w-4" aria-hidden="true" />}
          {muted ? "Unmute" : "Mute"}
        </Button>
      </div>
      {playError && <p role="alert" className="mt-3 text-center text-sm text-muted-foreground">The video couldn’t start. Press play to try again.</p>}
    </div>
  );
};
