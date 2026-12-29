import type { EnvironmentId, ProjectId } from "@t3tools/contracts/baseSchemas";
import { fileDisplayName } from "@t3tools/shared/path";
import { officePreviewKind } from "@t3tools/shared/filePreview";
import { filePreviewDelimiter } from "@t3tools/shared/delimitedPreview";
import { msg, T, useGT, useMessages } from "gt-react";
import { type MouseEvent, useRef, useState } from "react";
import { useAssetUrlRefresh, useAssetUrlState } from "~/assets/assetUrls";
import { useStableCallback } from "~/hooks/useStableCallback";
import { useProjects } from "~/state/entities";
import { useEnvironmentConnected } from "~/state/environments";
import { useFilesystemReadAccess } from "~/state/filesystem";
import { useProjectPathSearch } from "~/state/queries";
import { useEnvironmentQuery } from "~/state/query";
import { projectEnvironment } from "~/state/projects";
import { lazyPanel } from "~/lib/lazyPanel";
import { browserCanPlayAudio } from "../files/AudioPreview";
import { BinaryFilePreview } from "../files/BinaryFilePreview";
import { FontFilePreview } from "../files/FontFilePreview";
import { OfficeFilePreview } from "../files/OfficeFilePreview";
import { AttachmentImage } from "../media/AttachmentImage";
import { cancelDetachedImage } from "../media/cancelDetachedImage";
import { LargeTextPreview } from "../files/LargeTextPreview";
import { BrowserDocumentFrame } from "../files/BrowserDocumentFrame";
import {
  FileSurfaceFailure,
  FileSurfaceLoading,
  FileSurfaceNotice,
} from "../files/fileSurfaceChrome";
import { Button } from "../ui/button";
import { Dialog, DialogHeader, DialogPopup, DialogTitle } from "../ui/dialog";
import { Input } from "../ui/input";
import {
  selectedFilePreview,
  selectedProjectFiles,
  suggestedFileSearchName,
} from "./forkMachinePdfBrowse.logic";

const ReadOnlySourcePreview = lazyPanel(
  () => import("../files/ReadOnlySourcePreview"),
  <FileSurfaceLoading />,
);

interface ProjectTarget {
  readonly environmentId: EnvironmentId;
  readonly workspaceRoot: string;
  readonly title: string;
}

function SelectedAsset(props: { readonly target: ProjectTarget; readonly path: string }) {
  const m = useMessages();
  const resource = {
    _tag: "draft-workspace-file" as const,
    cwd: props.target.workspaceRoot,
    path: props.path,
  };
  const asset = useAssetUrlState(props.target.environmentId, resource);
  const refresh = useAssetUrlRefresh(props.target.environmentId, resource);
  if (asset._tag === "Failure") {
    return (
      <FileSurfaceFailure
        message={m(msg("This file is unavailable."))}
        onRetry={() => void refresh().catch(() => undefined)}
      />
    );
  }
  if (asset._tag !== "Success") return <FileSurfaceLoading />;
  const { name, mimeType, kind } = selectedFilePreview(props.path);
  if (kind === "image")
    return <SelectedImage key={asset.url} src={asset.url} name={name} mimeType={mimeType ?? ""} />;
  if (kind === "audio" && browserCanPlayAudio({ name, mimeType: mimeType ?? "" }))
    return <SelectedMedia key={asset.url} src={asset.url} name={name} kind="audio" />;
  if (kind === "video")
    return <SelectedMedia key={asset.url} src={asset.url} name={name} kind="video" />;
  if (kind === "archive" || kind === "sqlite")
    return <BinaryFilePreview src={asset.url} name={name} kind={kind} />;
  if (kind === "font") return <FontFilePreview src={asset.url} name={name} />;
  const officeKind = officePreviewKind({ name, mimeType: mimeType ?? "" });
  if (officeKind) return <OfficeFilePreview src={asset.url} name={name} kind={officeKind} />;
  if (kind !== "pdf")
    return (
      <p role="alert" className="p-4">
        <T>No preview for this file</T>
      </p>
    );
  return (
    <BrowserDocumentFrame
      src={asset.url}
      title={fileDisplayName(props.path)}
      pdf
      documentId={JSON.stringify([
        props.target.environmentId,
        props.target.workspaceRoot,
        props.path,
      ])}
    />
  );
}

function SelectedImage(props: {
  readonly src: string;
  readonly name: string;
  readonly mimeType: string;
}) {
  const gt = useGT();
  const [failed, setFailed] = useState(false);
  return failed ? (
    <FileSurfaceFailure message={gt`Unable to load image.`} />
  ) : (
    <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto p-4 scrollbar-gutter-both">
      <AttachmentImage
        {...props}
        ref={cancelDetachedImage}
        alt={props.name}
        draggable={false}
        className="max-h-full max-w-full object-contain"
        onError={() => setFailed(true)}
      />
    </div>
  );
}

/** No native media menu: the picker grants a preview, not share, download or remote playback. */
function SelectedMedia(props: {
  readonly src: string;
  readonly name: string;
  readonly kind: "audio" | "video";
}) {
  const gt = useGT();
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const media = useRef<HTMLMediaElement | null>(null);
  const attachMedia = useStableCallback((node: HTMLMediaElement | null) => {
    if (!node) return;
    node.disableRemotePlayback = true;
    media.current = node;
    return () => {
      if (media.current === node) media.current = null;
      queueMicrotask(() => {
        if (node.isConnected) return;
        node.pause();
        node.removeAttribute("src");
        node.load();
      });
    };
  });
  const common = {
    src: props.src,
    "aria-label": props.name,
    controlsList: "nodownload noremoteplayback nofullscreen",
    draggable: false,
    preload: "metadata",
    onPlay: () => setPlaying(true),
    onPause: () => setPlaying(false),
    onEnded: () => setPlaying(false),
    onError: () => setFailed(true),
    onContextMenu: (event: MouseEvent) => event.preventDefault(),
  } as const;
  if (failed)
    return (
      <FileSurfaceFailure
        message={props.kind === "audio" ? gt`Unable to load audio.` : gt`Unable to load video.`}
      />
    );
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 p-4">
      {props.kind === "video" ? (
        <video
          {...common}
          ref={attachMedia}
          disablePictureInPicture
          disableRemotePlayback
          playsInline
          className="min-h-0 max-h-full max-w-full"
        />
      ) : (
        <audio {...common} ref={attachMedia} />
      )}
      <Button
        variant="outline"
        onClick={() => {
          const node = media.current;
          if (!node) return;
          if (node.paused)
            void node.play().catch(() => {
              if (media.current === node) setFailed(true);
            });
          else node.pause();
        }}
      >
        {playing ? gt`Pause` : gt`Play`}
      </Button>
    </div>
  );
}

function SelectedSource(props: { readonly target: ProjectTarget; readonly path: string }) {
  const m = useMessages();
  const access = useFilesystemReadAccess(props.target.environmentId);
  const file = useEnvironmentQuery(
    access.canReadFiles
      ? projectEnvironment.readFile({
          environmentId: props.target.environmentId,
          input: { cwd: props.target.workspaceRoot, relativePath: props.path },
        })
      : null,
  );
  if (!access.canReadFiles)
    return access.isPending ? (
      <FileSurfaceLoading />
    ) : (
      <FileSurfaceFailure
        message={access.error ?? m(msg("This connection cannot read host files."))}
      />
    );
  if (file.error || file.data?.exists === false)
    return (
      <FileSurfaceFailure
        message={file.error ?? m(msg("This file is unavailable."))}
        onRetry={file.refresh}
      />
    );
  if (!file.data) return <FileSurfaceLoading />;
  const name = fileDisplayName(props.path);
  const delimiter = filePreviewDelimiter({ name });
  return (
    <>
      {file.data.truncated ? (
        <FileSurfaceNotice>
          <T>Preview limited to the first 1 MB.</T>
        </FileSurfaceNotice>
      ) : null}
      {delimiter ? (
        <LargeTextPreview
          name={name}
          text={file.data.contents}
          truncated={file.data.truncated}
          delimiter={delimiter}
        />
      ) : (
        <ReadOnlySourcePreview name={name} text={file.data.contents} />
      )}
    </>
  );
}

function BrowseProjectFiles(props: {
  readonly target: ProjectTarget;
  readonly suggestedName: string | null;
  readonly onBack: () => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const [query, setQuery] = useState("");
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const { target } = props;
  const search = useProjectPathSearch(
    {
      environmentId: selectedPath === null ? target.environmentId : null,
      cwd: selectedPath === null ? target.workspaceRoot : null,
      query: selectedPath === null ? query : null,
      kind: "file",
    },
    80,
  );
  const searchIsCurrent =
    !search.isPending &&
    search.searchedQuery === query.trim() &&
    search.searchedTarget.environmentId === target.environmentId &&
    search.searchedTarget.cwd === target.workspaceRoot &&
    !search.error;
  const paths = selectedProjectFiles(search.entries, !searchIsCurrent);
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 p-4">
      <div className="flex shrink-0 items-center gap-2">
        <Button
          variant="ghost"
          onClick={selectedPath === null ? props.onBack : () => setSelectedPath(null)}
        >
          {gt`Back`}
        </Button>
        <div className="min-w-0 flex-1 break-all text-sm">
          {target.title} · {selectedPath ?? target.workspaceRoot}
        </div>
      </div>
      {selectedPath === null ? (
        <>
          <Input
            aria-label={gt`Search files…`}
            value={query}
            maxLength={256}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={gt`Search files…`}
          />
          {props.suggestedName !== null && query !== props.suggestedName ? (
            <Button
              variant="outline"
              className="h-auto min-w-0 justify-start"
              onClick={() => setQuery(props.suggestedName ?? "")}
            >
              <span className="min-w-0 break-all text-start whitespace-normal">
                {gt`Search files…`} · {props.suggestedName}
              </span>
            </Button>
          ) : null}
          {search.error ? <p role="alert">{search.error}</p> : null}
          {search.isPending ? <FileSurfaceLoading /> : null}
          <div className="min-h-0 flex-1 overflow-y-auto">
            {paths.map((path) => (
              <Button
                key={path}
                variant="ghost"
                className="h-auto w-full justify-start"
                onClick={() => setSelectedPath(path)}
              >
                <span className="min-w-0 break-all text-start whitespace-normal">{path}</span>
              </Button>
            ))}
            {searchIsCurrent && search.truncated ? (
              <p className="p-2 text-sm text-muted-foreground">
                <T>More matches available. Refine your search.</T>
              </p>
            ) : searchIsCurrent && query.trim() && paths.length === 0 ? (
              <p className="p-2 text-sm text-muted-foreground">{m(msg("No matching files."))}</p>
            ) : null}
          </div>
        </>
      ) : selectedFilePreview(selectedPath).kind === "text" ? (
        <SelectedSource target={target} path={selectedPath} />
      ) : (
        <SelectedAsset target={target} path={selectedPath} />
      )}
    </div>
  );
}

/** Show the authored reference locally; open only the user-selected result from a selected project. */
export function ForkMachineFileBrowseDialog(props: {
  readonly environmentId: EnvironmentId;
  readonly machineLabel: string;
  readonly referencePath: string;
  readonly onClose: () => void;
}) {
  const gt = useGT();
  const projects = useProjects().filter(
    (project) =>
      project.environmentId === props.environmentId && !project.archivedAt && !project.isScratch,
  );
  const connected = useEnvironmentConnected(props.environmentId);
  const access = useFilesystemReadAccess(props.environmentId);
  const [projectId, setProjectId] = useState<ProjectId | null>(null);
  const selected = projects.find((project) => project.id === projectId);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) props.onClose();
      }}
    >
      <DialogPopup className="h-[85dvh] max-w-4xl">
        <DialogHeader>
          <DialogTitle className="me-10">
            {props.machineLabel} · <T>Files</T>
          </DialogTitle>
          <p className="me-10 max-h-20 overflow-y-auto break-all font-mono text-muted-foreground">
            {props.referencePath}
          </p>
        </DialogHeader>
        {!connected ? (
          <p role="alert" className="p-4">{gt`Not connected`}</p>
        ) : access.isPending ? (
          <FileSurfaceLoading />
        ) : !access.canReadFiles ? (
          <p role="alert" className="p-4">
            {access.error ?? gt`This connection cannot read host files.`}
          </p>
        ) : selected ? (
          <BrowseProjectFiles
            key={`${selected.id}:${selected.workspaceRoot}`}
            target={selected}
            suggestedName={suggestedFileSearchName(props.referencePath)}
            onBack={() => setProjectId(null)}
          />
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            <p className="mb-2 text-sm">{gt`Choose a project`}</p>
            {projects.map((project) => (
              <Button
                key={project.id}
                variant="ghost"
                className="h-auto w-full justify-start"
                onClick={() => setProjectId(project.id)}
              >
                <span className="min-w-0 text-start">
                  <span className="block truncate">{project.title}</span>
                  <span className="block break-all text-xs whitespace-normal text-muted-foreground">
                    {project.workspaceRoot}
                  </span>
                </span>
              </Button>
            ))}
            {projects.length === 0 ? (
              <p className="text-muted-foreground">
                <T>No projects yet</T>
              </p>
            ) : null}
          </div>
        )}
      </DialogPopup>
    </Dialog>
  );
}
