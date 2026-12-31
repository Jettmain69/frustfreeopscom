import { useRef, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import explainerVideo from "@/assets/frustfreeops-how-it-works.mp4.asset.json";
import explainerPoster from "@/assets/frustfreeops-how-it-works-poster.jpg.asset.json";

export const HowItWorksVideo = () => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);

  const toggleSound = () => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    setMuted(video.muted);
  };

  return (
    <div className="mx-auto mb-14 max-w-5xl">
      <div className="mb-4 text-center">
        <p className="text-sm font-semibold uppercase tracking-wide text-primary">Watch the 45-second overview</p>
        <p className="mt-2 text-sm text-muted-foreground">Sound is off by default. Use Unmute to hear the narration.</p>
      </div>
      <div className="relative overflow-hidden rounded-xl border border-primary/25 bg-black shadow-lg shadow-background/30">
        <video
          ref={videoRef}
          className="aspect-video w-full"
          src={explainerVideo.url}
          poster={explainerPoster.url}
          controls
          controlsList="nodownload noplaybackrate"
          disablePictureInPicture
          disableRemotePlayback
          playsInline
          preload="metadata"
          muted={muted}
          onVolumeChange={event => setMuted(event.currentTarget.muted)}
          onContextMenu={event => event.preventDefault()}
          onDragStart={event => event.preventDefault()}
          aria-label="How FrustFreeOps works explainer video"
        >
          Your browser does not support embedded video.
        </video>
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
    </div>
  );
};
