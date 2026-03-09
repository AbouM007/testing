import { Project } from '@/types/project';
import { Link } from 'react-router-dom';
import { ExternalLink, Copy, Pencil } from 'lucide-react';

interface ProjectCardProps {
  project: Project;
}

const STATUS_STYLES: Record<Project['status'], string> = {
  draft: 'bg-muted text-muted-foreground',
  generating: 'bg-accent/20 text-accent',
  ready: 'bg-primary/15 text-primary',
  published: 'bg-emerald-500/15 text-emerald-400',
};

export function ProjectCard({ project }: ProjectCardProps) {
  return (
    <div className="group relative glass rounded-xl overflow-hidden hover:glow-primary transition-all duration-300">
      {/* Style seed color strip */}
      <div className="h-1.5 w-full" style={{ background: project.styleSeed.hex }} />

      <div className="p-5">
        <div className="flex items-start justify-between mb-3">
          <div>
            <h3 className="font-semibold text-foreground text-lg leading-tight">{project.name}</h3>
            <p className="text-sm text-muted-foreground mt-1 line-clamp-2">{project.description}</p>
          </div>
          <span className={`text-xs px-2.5 py-1 rounded-full font-medium shrink-0 ml-3 ${STATUS_STYLES[project.status]}`}>
            {project.status}
          </span>
        </div>

        {/* Style seed preview */}
        <div className="flex items-center gap-3 mb-4 text-xs text-muted-foreground">
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded-full" style={{ background: project.styleSeed.hex }} />
            <span>{project.styleSeed.hex}</span>
          </div>
          <span>•</span>
          <span className="capitalize">{project.styleSeed.mood}</span>
          <span>•</span>
          <span className="capitalize">{project.styleSeed.lightingStyle}</span>
        </div>

        {/* Info row */}
        <div className="flex items-center gap-2 text-xs text-muted-foreground mb-4">
          <span>{project.targetCountry}</span>
          <span>•</span>
          <span>{project.price} {project.currency}</span>
          <span>•</span>
          <span>{project.language}</span>
        </div>

        {/* Actions */}
        <div className="flex gap-2">
          <Link
            to={`/project/${project.id}`}
            className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            View
          </Link>
          <button className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-secondary text-secondary-foreground text-sm hover:bg-secondary/80 transition-colors">
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-secondary text-secondary-foreground text-sm hover:bg-secondary/80 transition-colors">
            <Copy className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
