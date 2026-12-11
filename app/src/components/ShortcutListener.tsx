import { useEffect } from 'react';
import { useProjectStore } from '../store/useProjectStore';
import { isEditableTarget } from '../utils/dom';

function isInputTarget(): boolean {
  return isEditableTarget(document.activeElement);
}

export function ShortcutListener() {
  const undo = useProjectStore(state => state.undo);
  const redo = useProjectStore(state => state.redo);
  const duplicateElement = useProjectStore(state => state.duplicateElement);
  const deleteElement = useProjectStore(state => state.deleteElement);
  const toggleGrid = useProjectStore(state => state.toggleGrid);
  const toggleWireframe = useProjectStore(state => state.toggleWireframe);
  const { setPreview, preview } = useProjectStore(state => ({
    setPreview: state.setPreview,
    preview: state.view.preview,
  }));
  const getSelectedElements = useProjectStore(
    state => state.getSelectedElements,
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isInputTarget()) {
        return;
      }

      const key = event.key.toLowerCase();

      if (event.ctrlKey) {
        if (key === 'z') {
          event.preventDefault();
          undo();
          return;
        }
        if (key === 'y') {
          event.preventDefault();
          redo();
          return;
        }
        if (key === 'd') {
          event.preventDefault();
          getSelectedElements().forEach(element =>
            duplicateElement(element.id),
          );
          return;
        }
        return;
      }

      if (key === 'delete') {
        event.preventDefault();
        getSelectedElements().forEach(element => deleteElement(element.id));
        return;
      }
      if (key === 'g') {
        event.preventDefault();
        toggleGrid();
        return;
      }
      if (key === 'w') {
        event.preventDefault();
        toggleWireframe();
        return;
      }
      if (key === 'p') {
        event.preventDefault();
        setPreview(!preview);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [
    undo,
    redo,
    duplicateElement,
    deleteElement,
    toggleGrid,
    toggleWireframe,
    setPreview,
    preview,
    getSelectedElements,
  ]);

  return null;
}
