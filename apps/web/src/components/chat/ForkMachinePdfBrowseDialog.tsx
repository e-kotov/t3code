import type { EnvironmentId, ProjectId } from "@t3tools/contracts";
import { fileDisplayName } from "@t3tools/shared/path";
import { msg, T, useGT, useMessages } from "gt-react";
import { useState } from "react";
import { useAssetUrlRefresh, useAssetUrlState } from "~/assets/assetUrls";
import { useProjects } from "~/state/entities";
import { useEnvironmentConnected } from "~/state/environments";
import { useFilesystemReadAccess } from "~/state/filesystem";
import { useProjectPathSearch } from "~/state/queries";
import { BrowserDocumentFrame } from "../files/BrowserDocumentFrame";
import { FileSurfaceFailure, FileSurfaceLoading } from "../files/fileSurfaceChrome";
import { Button } from "../ui/button";
import { Dialog, DialogHeader, DialogPopup, DialogTitle } from "../ui/dialog";
import { Input } from "../ui/input";
import { selectedProjectPdfs, suggestedPdfSearchName } from "./forkMachinePdfBrowse.logic";

interface ProjectTarget {
  readonly environmentId: EnvironmentId;
  readonly workspaceRoot: string;
  readonly title: string;
}

function SelectedPdf(props: { readonly target: ProjectTarget; readonly path: string }) {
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

function BrowseProjectPdfs(props: {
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
  const paths = selectedProjectPdfs(search.entries, !searchIsCurrent);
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
      ) : (
        <SelectedPdf target={target} path={selectedPath} />
      )}
    </div>
  );
}

/** Show the authored reference locally; open only the user-selected result from a selected project. */
export function ForkMachinePdfBrowseDialog(props: {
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
            {props.machineLabel} · {gt`PDF files`}
          </DialogTitle>
          <p
            className="me-10 line-clamp-2 break-all font-mono text-sm text-muted-foreground"
            title={props.referencePath}
          >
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
          <BrowseProjectPdfs
            key={`${selected.id}:${selected.workspaceRoot}`}
            target={selected}
            suggestedName={suggestedPdfSearchName(props.referencePath)}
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
