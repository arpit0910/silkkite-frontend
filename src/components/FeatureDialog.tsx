import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { Button } from '../ui/index.js';

export function FeatureDialog({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const dialog = ref.current; dialog?.showModal(); return () => dialog?.close(); }, []);
  return <dialog ref={ref} className="feature-dialog" aria-label={title} onCancel={e => { e.preventDefault(); onClose(); }}><div className="feature-dialog-heading"><h2>{title}</h2><Button variant="ghost" size="sm" onClick={onClose} aria-label="Close dialog"><X size={18} /></Button></div>{children}</dialog>;
}
