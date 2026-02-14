import { useState, useCallback } from 'react';
import './index.css';
import Skills from './pages/Skills';
import Tools from './pages/Tools';
import Workflows from './pages/Workflows';
import Auth from './pages/Auth';
import Visualizer from './pages/Visualizer';
import Chat from './pages/Chat';

const PAGES = [
  { id: 'skills', label: 'Skills' },
  { id: 'chat', label: 'Chat' },
  { id: 'visualizer', label: 'Visualizer' },
  { id: 'tools', label: 'Tools' },
  { id: 'workflows', label: 'Workflows' },
  { id: 'auth', label: 'Auth' },
  { id: 'settings', label: 'Settings' },
];

export default function App() {
  const [page, setPage] = useState('skills');
  const [createSkillFromContent, setCreateSkillFromContent] = useState(null);

  const handleSaveAsSkill = useCallback((payload) => {
    setCreateSkillFromContent(payload);
    setPage('skills');
  }, []);

  return (
    <div className="min-h-screen flex flex-col">
      <nav className="border-b border-gray-700 bg-gray-900/80 px-4 py-3 flex flex-wrap gap-2">
        {PAGES.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setPage(p.id)}
            className={`px-3 py-1.5 rounded text-sm ${
              page === p.id
                ? 'bg-indigo-600 text-white'
                : 'text-gray-300 hover:bg-gray-700'
            }`}
          >
            {p.label}
          </button>
        ))}
      </nav>
      <main className="flex-1">
        {page === 'skills' && (
          <Skills
            createSkillFromContent={createSkillFromContent}
            clearCreateSkillFromContent={() => setCreateSkillFromContent(null)}
          />
        )}
        {page === 'chat' && <Chat onSaveAsSkill={handleSaveAsSkill} />}
        {page === 'visualizer' && <Visualizer />}
        {page === 'tools' && <Tools />}
        {page === 'workflows' && <Workflows />}
        {page === 'auth' && <Auth />}
        {page === 'settings' && (
          <div className="p-6 text-gray-400">Settings — coming soon</div>
        )}
      </main>
    </div>
  );
}
