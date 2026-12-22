"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, Notice } from "./ui";
import { UploadForm, VideoLinkForm } from "./add-media";

export function AddMediaButtons({ uploadsEnabled }: { uploadsEnabled: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState<null | "upload" | "link">(null);
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="secondary" onClick={() => setOpen("link")}>
        Add a video link
      </Button>
      <Button onClick={() => setOpen("upload")}>Upload</Button>
      <Dialog open={open === "upload"} onClose={() => setOpen(null)} title="Upload photos or videos" description="They go into the library. Place them on a page from the page editor." size="lg">
        {uploadsEnabled ? (
          <UploadForm
            accept="any"
            onUploaded={(ids) => {
              setOpen(null);
              if (ids.length === 1) router.push(`/admin/content/media/${ids[0]}`);
              else router.refresh();
            }}
          />
        ) : (
          <Notice tone="warning" title="File uploads are not set up yet">
            Ask your developer to connect Supabase Storage. You can still add YouTube, TikTok and Facebook videos by link.
          </Notice>
        )}
      </Dialog>
      <Dialog open={open === "link"} onClose={() => setOpen(null)} title="Add a video link" description="Paste a link from YouTube, TikTok or Facebook. The video stays on that platform and plays on your site." size="md">
        <VideoLinkForm
          autoFocus
          onAdded={(id) => {
            setOpen(null);
            router.push(`/admin/content/media/${id}`);
          }}
        />
      </Dialog>
    </div>
  );
}
