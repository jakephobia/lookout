/* LOOKOUT — ProjectBar (Step 7, W15).
 *
 * Pulsante "Apri progetto" della topbar: apre il modal di gestione progetti.
 * Il vecchio <select> del progetto è stato rimosso dall'header.
 */

import { Button, Icon } from './ui';

const OPEN_PROJECT_ICON_SIZE = 16;

interface ProjectBarProps {
  loading?: boolean;
  onOpenProjects: () => void;
}

export function ProjectBar({
  loading = false,
  onOpenProjects,
}: ProjectBarProps) {
  return (
    <Button
      variant="secondary"
      size="sm"
      className="lookout-topbar-open-project"
      onClick={onOpenProjects}
      disabled={loading}
      aria-haspopup="dialog"
      title="Apri un progetto salvato"
    >
      <Icon name="search" size={OPEN_PROJECT_ICON_SIZE} />
      Apri progetto
    </Button>
  );
}
