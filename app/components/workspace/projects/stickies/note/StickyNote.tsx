import type { Note } from "../types/note.type";
import { NOTE_COLOR_MAP } from "../types/noteColor.type";
import StickyContent from "./StickyContent";
import StickyToolbar from "./StickyToolbar";
import { useState, useEffect, useRef, memo, useMemo } from "react";
import type { Editor } from "@tiptap/react";
import { GripVertical, FolderKanban } from "lucide-react";
import { useParams } from "react-router";
import { useWorkspaceProjects } from "~/query/workspace";

interface StickyNoteProps {
  note: Note;
  onUpdate: (id: string, updates: Partial<Note>) => void;
  onDelete: (id: string) => void;
  dragHandleProps?: React.HTMLAttributes<HTMLDivElement>;
  isDragging?: boolean;
  isOverlay?: boolean;
}

const StickyNote = memo(function StickyNote({
  note,
  onUpdate,
  onDelete,
  dragHandleProps,
  isDragging,
  isOverlay,
}: StickyNoteProps) {
  const { workspaceId } = useParams();
  const { projects = [] } = useWorkspaceProjects(workspaceId || "");
  const colorConfig = NOTE_COLOR_MAP[note.color];
  const [editor, setEditor] = useState<Editor | null>(null);
  const [localTitle, setLocalTitle] = useState(note.title || "");
  const titleFocusedRef = useRef(false);

  const projectName = useMemo(() => {
    if (!note.projectId) return null;
    return projects.find(p => p._id === note.projectId)?.name;
  }, [note.projectId, projects]);

  // Only sync title from server when not currently editing it
  useEffect(() => {
    if (titleFocusedRef.current) return;
    if (note.title !== undefined && note.title !== localTitle) {
      setLocalTitle(note.title);
    }
  }, [note.title]);

  // Debounce title update
  useEffect(() => {
    if (!titleFocusedRef.current) return;
    const timer = setTimeout(() => {
      if (localTitle !== note.title) {
        onUpdate(note._id, { title: localTitle });
      }
    }, 800);
    return () => clearTimeout(timer);
  }, [localTitle, note._id, note.title, onUpdate]);

  // Derive a slightly darker shade for the top accent
  const topAccentStyle = {
    backgroundColor: colorConfig.bg,
    filter: "brightness(0.88)",
  };

  return (
    <div
      className={`group relative flex flex-col rounded overflow-hidden transition-all duration-200 ${
        isDragging
          ? "shadow-md scale-[1.02] rotate-1"
          : "hover:shadow-md hover:-translate-y-0.5"
      }`}
      style={{
        backgroundColor: colorConfig.bg,
        color: colorConfig.text,
      }}
    >
      {/* Top accent bar + drag handle */}
      <div
        className="h-7 flex items-center justify-between px-3 cursor-grab active:cursor-grabbing active:outline-0 select-none"
        style={topAccentStyle}
        {...dragHandleProps}
      >
        {/* Project Badge or Tags in header */}
        <div className="flex items-center gap-2 flex-1 min-w-0 overflow-hidden">
          {projectName && (
             <div className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-black/10 text-[9px] font-bold uppercase tracking-wider shrink-0">
               <FolderKanban className="h-2.5 w-2.5" />
               {projectName}
             </div>
          )}
          
          <div className="flex items-center gap-1 overflow-hidden">
            {note.tags && note.tags.length > 0 ? (
              note.tags.slice(0, 2).map((tag) => (
                <span
                  key={tag._id}
                  className="px-1.5 py-0 text-[9px] rounded font-semibold text-white shrink-0"
                  style={{ backgroundColor: tag.color || "#aaa" }}
                >
                  {tag.name}
                </span>
              ))
            ) : !projectName && (
              <span className="text-[10px] opacity-40 italic">Sticky note</span>
            )}
          </div>
        </div>
        <GripVertical className="h-3.5 w-3.5 opacity-30 shrink-0" />
      </div>

      {/* Title */}
      <div className="px-4 pt-3 pb-0">
        <input
          type="text"
          value={localTitle}
          onChange={(e) => setLocalTitle(e.target.value)}
          onFocus={() => {
            titleFocusedRef.current = true;
          }}
          onBlur={() => {
            titleFocusedRef.current = false;
            if (localTitle !== note.title) {
              onUpdate(note._id, { title: localTitle });
            }
          }}
          placeholder="Title…"
          className="w-full bg-transparent border-none outline-none font-bold text-base placeholder:opacity-40"
          style={{ color: "inherit" }}
        />
      </div>

      {/* Content */}
      <StickyContent note={note} onUpdate={onUpdate} onReady={setEditor} isOverlay={isOverlay} />

      {/* Toolbar — show on group-hover */}
      <div className="opacity-0 group-hover:opacity-100 transition-opacity duration-150">
        <StickyToolbar
          note={note}
          onUpdate={onUpdate}
          onDelete={onDelete}
          editor={editor}
        />
      </div>
    </div>
  );
}, (prev, next) => {
  return (
    prev.note === next.note &&
    prev.isDragging === next.isDragging &&
    prev.isOverlay === next.isOverlay &&
    prev.onUpdate === next.onUpdate &&
    prev.onDelete === next.onDelete
  );
});

export default StickyNote;
