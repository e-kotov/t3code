import { useGT } from "gt-react";
import { SearchIcon } from "lucide-react";
import { FileSurfaceAction } from "./fileSurfaceChrome";

export function ForkPdfFindAction({ onPress }: { onPress: () => void }) {
  const gt = useGT();
  return (
    <FileSurfaceAction label={gt`Find in PDF`} onPress={onPress}>
      <SearchIcon className="size-3.5" />
    </FileSurfaceAction>
  );
}
