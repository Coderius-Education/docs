import { useCallback, useRef, useState } from 'react';
import { readUploadedFiles } from '../readFiles';
import type { CheckerConfig, ProjectFiles } from '../types';
import styles from './styles.module.css';

interface UploadZoneProps {
  config: CheckerConfig;
  onLoaded: (files: ProjectFiles, warnings: string[], losseBestanden?: boolean) => void;
  onError: (message: string) => void;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  /** De docentweergave: die bewaart de upload, dus video meteen inlezen. */
  docent?: boolean;
  /**
   * Eén regel in plaats van een groot vak: er staat al een project, en het
   * rapport moet op het scherm passen (config.compact).
   */
  klein?: boolean;
}

export function UploadZone({
  config,
  onLoaded,
  onError,
  busy,
  setBusy,
  docent = false,
  klein = false,
}: UploadZoneProps) {
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  const handleSource = useCallback(
    async (source: FileList | File[] | DataTransferItemList) => {
      setBusy(true);
      try {
        const { files, warnings, losseBestanden } = await readUploadedFiles(source, {
          classify: config.classify,
          textKinds: config.textKinds,
          imageKinds: config.imageKinds,
          videoKinds: config.videoKinds,
          videoInGeheugen: docent,
          isBibliotheek: config.bibliotheek
            ? (pad) => config.bibliotheek?.(pad, '') ?? false
            : undefined,
        });
        onLoaded(files, warnings, losseBestanden);
      } catch (err) {
        onError(err instanceof Error ? err.message : String(err));
      } finally {
        setBusy(false);
      }
    },
    [config, onLoaded, onError, setBusy, docent],
  );

  const handleFileInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = e.target.files;
      if (files && files.length > 0) handleSource(files);
      // Een lege map geeft een change zonder bestanden; eerst gebeurde er dan
      // niets, en wist de leerling niet waarom.
      else if (files) onError('Deze map is leeg. Kies de map waar je projectbestanden in staan.');
      e.target.value = '';
    },
    [handleSource, onError],
  );

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setDragging(false);
      // Bezig (inlezen of een PDF maken): een gesleept bestand wacht niet,
      // het telt niet. De knoppen staan dan ook uit.
      if (busy) return;
      if (e.dataTransfer.items?.length) {
        handleSource(e.dataTransfer.items);
      } else if (e.dataTransfer.files?.length) {
        handleSource(e.dataTransfer.files);
      }
    },
    [handleSource, busy],
  );

  return (
    <div
      className={`${styles.dropZone} ${klein ? styles.dropZoneKlein : ''} ${dragging ? styles.dropZoneActive : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
    >
      {klein ? (
        <p className={styles.dropZoneText}>Een ander project? Sleep het hierheen, of:</p>
      ) : (
        <>
          <p className={styles.dropZoneText}>Sleep hier je projectmap of .zip-bestand naartoe</p>
          <p className={styles.dropZoneOr}>of</p>
        </>
      )}
      <div className={styles.dropZoneButtons}>
        <button
          type="button"
          className={styles.uploadButton}
          onClick={() => fileInputRef.current?.click()}
          disabled={busy}
        >
          Kies bestanden of een zip
        </button>
        <button
          type="button"
          className={styles.uploadButton}
          onClick={() => folderInputRef.current?.click()}
          disabled={busy}
        >
          Kies een map
        </button>
      </div>
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept={config.accept}
        className="coderius-alleen-lezer"
        onChange={handleFileInputChange}
        // De knoppen erboven openen dit veld; zelf is het onzichtbaar. Zonder
        // deze twee kwam Tab er twee keer op uit, en hoorde een schermlezer
        // vier knoppen.
        tabIndex={-1}
        aria-hidden="true"
      />
      <input
        ref={folderInputRef}
        type="file"
        multiple
        // Niet-standaard attribuut, wel breed ondersteund voor mapselectie.
        // Als los object: @types/react kent het pas vanaf 19.3.3. Als gewoon
        // attribuut keurt een oudere versie het af, en met @ts-expect-error
        // erboven een nieuwere (de aanwijzing is dan overbodig).
        {...({ webkitdirectory: '' } as Record<string, string>)}
        className="coderius-alleen-lezer"
        onChange={handleFileInputChange}
        // De knoppen erboven openen dit veld; zelf is het onzichtbaar. Zonder
        // deze twee kwam Tab er twee keer op uit, en hoorde een schermlezer
        // vier knoppen.
        tabIndex={-1}
        aria-hidden="true"
      />
    </div>
  );
}
