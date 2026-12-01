import React, { useState, useEffect, useRef, useMemo } from 'react';

const FOLDER_THEMES = {
  universe: {
    id: 'universe',
    label: 'Universo',
    gradient: 'from-purple-900/75 via-fuchsia-950/40 to-[#111115]',
    cover: 'from-purple-600 via-pink-500 to-indigo-600',
    accent: 'text-pink-400',
    badge: 'bg-pink-500/15 border-pink-500/35 text-pink-300',
    ring: 'ring-pink-500/40',
    dot: 'bg-pink-400'
  },
  emerald: {
    id: 'emerald',
    label: 'Esmeralda',
    gradient: 'from-emerald-900/70 via-green-950/35 to-[#111115]',
    cover: 'from-emerald-500 via-green-500 to-teal-600',
    accent: 'text-emerald-400',
    badge: 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300',
    ring: 'ring-emerald-500/40',
    dot: 'bg-emerald-400'
  },
  rose: {
    id: 'rose',
    label: 'Romántico',
    gradient: 'from-rose-900/70 via-pink-950/35 to-[#111115]',
    cover: 'from-rose-500 via-pink-500 to-red-500',
    accent: 'text-rose-400',
    badge: 'bg-rose-500/15 border-rose-500/35 text-rose-300',
    ring: 'ring-rose-500/40',
    dot: 'bg-rose-400'
  },
  cyan: {
    id: 'cyan',
    label: 'Océano',
    gradient: 'from-cyan-900/70 via-sky-950/35 to-[#111115]',
    cover: 'from-cyan-500 via-sky-500 to-blue-600',
    accent: 'text-cyan-400',
    badge: 'bg-cyan-500/15 border-cyan-500/35 text-cyan-300',
    ring: 'ring-cyan-500/40',
    dot: 'bg-cyan-400'
  },
  amber: {
    id: 'amber',
    label: 'Atardecer',
    gradient: 'from-amber-900/70 via-orange-950/35 to-[#111115]',
    cover: 'from-amber-500 via-orange-500 to-rose-500',
    accent: 'text-amber-400',
    badge: 'bg-amber-500/15 border-amber-500/35 text-amber-300',
    ring: 'ring-amber-500/40',
    dot: 'bg-amber-400'
  },
  violet: {
    id: 'violet',
    label: 'Noche',
    gradient: 'from-violet-900/70 via-indigo-950/35 to-[#111115]',
    cover: 'from-violet-500 via-purple-500 to-fuchsia-600',
    accent: 'text-violet-400',
    badge: 'bg-violet-500/15 border-violet-500/35 text-violet-300',
    ring: 'ring-violet-500/40',
    dot: 'bg-violet-400'
  }
};

const CUSTOM_THEME_KEYS = ['emerald', 'rose', 'cyan', 'amber', 'violet'];
const FOLDER_SUGGESTIONS = ['Nuestras Favoritas', 'Audios de Voz', 'Para Viajar', 'Románticas'];

const UNIVERSE_FOLDER = {
  id: 'universe',
  name: 'Nuestro Universo',
  description: 'Banda sonora del Scroll Infinito y tu Universo 3D.',
  color: 'universe',
  isSystem: true
};

const formatDuration = (secs) => {
  if (!secs || isNaN(secs) || secs < 0) return '0:00';
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
};

const getAudioFolderId = (audio) => audio?.folderId || 'universe';

const getAudioStableKey = (audio, fallbackIdx) =>
  audio?.id || audio?.public_id || `${audio?.url || 'track'}_${fallbackIdx}`;

const getSpotifyEmbedUrl = (url) => {
  if (!url) return '';
  if (url.includes('spotify.com/embed/')) return url;
  const match = url.match(/spotify\.com\/(?:[a-zA-Z-]+\/)?(track|playlist|album|artist)\/([a-zA-Z0-9]+)/);
  if (match) return `https://open.spotify.com/embed/${match[1]}/${match[2]}?utm_source=generator&theme=0`;
  return url;
};

export default function MusicTab({
  formData,
  setFormData,
  planData,
  handleAudioUpload,
  uploading = false,
  autoSavePlaylist,
  setDeleteModal,
  user,
  totalBytes,
  setTotalBytes,
  isExpired,
  isCollaborator = false,
  onExpiredAction
}) {
  const [selectedFolderId, setSelectedFolderId] = useState('universe');
  const [folderModal, setFolderModal] = useState(null);
  const [folderError, setFolderError] = useState('');
  const [isSavingFolder, setIsSavingFolder] = useState(false);
  const savingFolderRef = useRef(false);
  const addingSpotifyRef = useRef(false);
  const [showSpotifyBox, setShowSpotifyBox] = useState(false);
  const [spotifyInput, setSpotifyInput] = useState('');
  const [spotifyTitleInput, setSpotifyTitleInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Edición inline del título de una pista (para que hacer clic en la fila reproduzca directo estilo Spotify)
  const [editingTrackKey, setEditingTrackKey] = useState(null);
  const [editingTrackName, setEditingTrackName] = useState('');

  // Drag & drop dentro de la carpeta
  const [draggedKey, setDraggedKey] = useState(null);

  // Estado del Reproductor Estilo Spotify
  const playerAudioRef = useRef(null);
  const [playerQueueFolderId, setPlayerQueueFolderId] = useState(null);
  const [currentTrackKey, setCurrentTrackKey] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.85);
  const [isMuted, setIsMuted] = useState(false);
  const [isShuffle, setIsShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState('all'); // 'off' | 'all' | 'one'
  const [activeSpotifyEmbed, setActiveSpotifyEmbed] = useState(null);

  const allAudios = useMemo(() => formData.customAudios || [], [formData.customAudios]);
  const customFolders = useMemo(() => (Array.isArray(formData.musicFolders) ? formData.musicFolders : []), [formData.musicFolders]);
  const allFolders = useMemo(() => [UNIVERSE_FOLDER, ...customFolders], [customFolders]);

  useEffect(() => {
    if (!allFolders.some(f => f.id === selectedFolderId)) {
      setSelectedFolderId('universe');
    }
  }, [allFolders, selectedFolderId]);

  useEffect(() => {
    setSearchQuery('');
    setShowSpotifyBox(false);
    setEditingTrackKey(null);
  }, [selectedFolderId]);

  const activeFolder = useMemo(
    () => allFolders.find(f => f.id === selectedFolderId) || UNIVERSE_FOLDER,
    [allFolders, selectedFolderId]
  );
  const activeTheme = FOLDER_THEMES[activeFolder.color] || FOLDER_THEMES.emerald;

  const indexedAudios = useMemo(
    () =>
      allAudios.map((audio, globalIdx) => ({
        ...audio,
        _globalIdx: globalIdx,
        _key: getAudioStableKey(audio, globalIdx),
        _folderId: getAudioFolderId(audio),
        _isSpotify: !!(audio.isSpotify || (audio.url && audio.url.includes('spotify')))
      })),
    [allAudios]
  );

  const folderAudios = useMemo(
    () => indexedAudios.filter(a => a._folderId === activeFolder.id),
    [indexedAudios, activeFolder.id]
  );

  const visibleAudios = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return folderAudios;
    return folderAudios.filter(a => (a.name || '').toLowerCase().includes(q));
  }, [folderAudios, searchQuery]);

  const folderCounts = useMemo(() => {
    const map = {};
    allFolders.forEach(f => { map[f.id] = 0; });
    indexedAudios.forEach(a => {
      const fid = allFolders.some(f => f.id === a._folderId) ? a._folderId : 'universe';
      map[fid] = (map[fid] || 0) + 1;
    });
    return map;
  }, [allFolders, indexedAudios]);

  const activeQueue = useMemo(() => {
    if (!playerQueueFolderId) return [];
    return indexedAudios.filter(a => a._folderId === playerQueueFolderId && !a._isSpotify);
  }, [indexedAudios, playerQueueFolderId]);

  const currentTrack = useMemo(
    () => activeQueue.find(t => t._key === currentTrackKey) || null,
    [activeQueue, currentTrackKey]
  );

  const playingFolder = useMemo(
    () => allFolders.find(f => f.id === playerQueueFolderId) || null,
    [allFolders, playerQueueFolderId]
  );
  const playingTheme = FOLDER_THEMES[playingFolder?.color] || FOLDER_THEMES.emerald;

  useEffect(() => {
    const audioEl = playerAudioRef.current;
    return () => {
      if (audioEl) {
        try { audioEl.pause(); } catch {}
      }
    };
  }, []);

  useEffect(() => {
    if (playerAudioRef.current) {
      playerAudioRef.current.volume = isMuted ? 0 : volume;
    }
  }, [volume, isMuted]);

  const playTrackItem = (trackItem, folderId = activeFolder.id) => {
    if (!trackItem) return;

    if (trackItem._isSpotify) {
      if (playerAudioRef.current) playerAudioRef.current.pause();
      setIsPlaying(false);
      setActiveSpotifyEmbed({ url: getSpotifyEmbedUrl(trackItem.url), name: trackItem.name || 'Canción de Spotify' });
      return;
    }

    setActiveSpotifyEmbed(null);
    const audio = playerAudioRef.current;
    if (!audio) return;

    if (currentTrackKey === trackItem._key && playerQueueFolderId === folderId) {
      if (audio.paused) {
        audio.play().then(() => setIsPlaying(true)).catch(console.warn);
      } else {
        audio.pause();
        setIsPlaying(false);
      }
      return;
    }

    setPlayerQueueFolderId(folderId);
    setCurrentTrackKey(trackItem._key);
    setCurrentTime(0);
    setDuration(0);

    audio.src = trackItem.url;
    audio.currentTime = 0;
    audio.volume = isMuted ? 0 : volume;
    audio.play()
      .then(() => setIsPlaying(true))
      .catch(err => {
        console.error('Error reproduciendo pista:', err);
        setIsPlaying(false);
      });
  };

  const handlePlayFolder = (folderId = activeFolder.id, shuffleStart = false) => {
    const playable = indexedAudios.filter(a => a._folderId === folderId && !a._isSpotify);
    if (playable.length === 0) {
      const firstSpotify = indexedAudios.find(a => a._folderId === folderId && a._isSpotify);
      if (firstSpotify) playTrackItem(firstSpotify, folderId);
      return;
    }

    if (!shuffleStart && playerQueueFolderId === folderId && currentTrack && playerAudioRef.current) {
      if (playerAudioRef.current.paused) {
        playerAudioRef.current.play().then(() => setIsPlaying(true)).catch(console.warn);
      } else {
        playerAudioRef.current.pause();
        setIsPlaying(false);
      }
      return;
    }

    if (shuffleStart) setIsShuffle(true);
    const startTrack = shuffleStart
      ? playable[Math.floor(Math.random() * playable.length)]
      : playable[0];

    playTrackItem(startTrack, folderId);
  };

  const handleNextTrack = (fromEnded = false) => {
    if (activeQueue.length === 0) return;

    if (fromEnded && repeatMode === 'one' && playerAudioRef.current) {
      playerAudioRef.current.currentTime = 0;
      playerAudioRef.current.play().then(() => setIsPlaying(true)).catch(console.warn);
      return;
    }

    const currentIdx = activeQueue.findIndex(t => t._key === currentTrackKey);
    let nextIdx;

    if (isShuffle && activeQueue.length > 1) {
      do {
        nextIdx = Math.floor(Math.random() * activeQueue.length);
      } while (nextIdx === currentIdx);
    } else {
      nextIdx = currentIdx + 1;
      if (nextIdx >= activeQueue.length) {
        if (fromEnded && repeatMode === 'off') {
          setIsPlaying(false);
          return;
        }
        nextIdx = 0;
      }
    }

    const nextTrack = activeQueue[nextIdx];
    if (nextTrack && playerAudioRef.current) {
      setCurrentTrackKey(nextTrack._key);
      setCurrentTime(0);
      setDuration(0);
      playerAudioRef.current.src = nextTrack.url;
      playerAudioRef.current.play().then(() => setIsPlaying(true)).catch(console.warn);
    }
  };

  const handlePrevTrack = () => {
    if (activeQueue.length === 0 || !playerAudioRef.current) return;

    if (playerAudioRef.current.currentTime > 3) {
      playerAudioRef.current.currentTime = 0;
      setCurrentTime(0);
      return;
    }

    const currentIdx = activeQueue.findIndex(t => t._key === currentTrackKey);
    const prevIdx = (currentIdx - 1 + activeQueue.length) % activeQueue.length;
    const prevTrack = activeQueue[prevIdx];
    if (prevTrack) {
      setCurrentTrackKey(prevTrack._key);
      setCurrentTime(0);
      setDuration(0);
      playerAudioRef.current.src = prevTrack.url;
      playerAudioRef.current.play().then(() => setIsPlaying(true)).catch(console.warn);
    }
  };

  const handleTogglePlayPause = () => {
    const audio = playerAudioRef.current;
    if (!audio || !currentTrack) return;
    if (audio.paused) {
      audio.play().then(() => setIsPlaying(true)).catch(console.warn);
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  };

  const handleProgressBarClick = (e) => {
    const audio = playerAudioRef.current;
    if (!audio || !duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    audio.currentTime = ratio * duration;
    setCurrentTime(audio.currentTime);
  };

  const cycleRepeatMode = () => {
    setRepeatMode(prev => (prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off'));
  };

  // --- CARPETAS CRUD ---
  const openCreateFolderModal = (presetName = '') => {
    if (isCollaborator) return;
    if (isExpired) {
      if (onExpiredAction) onExpiredAction('crear carpetas de música');
      return;
    }
    setFolderError('');
    const nextColor = CUSTOM_THEME_KEYS[customFolders.length % CUSTOM_THEME_KEYS.length];
    setFolderModal({
      mode: 'create',
      name: typeof presetName === 'string' ? presetName : '',
      description: '',
      color: nextColor
    });
  };

  const openEditFolderModal = (folder) => {
    if (isCollaborator || folder.isSystem) return;
    if (isExpired) {
      if (onExpiredAction) onExpiredAction('editar carpetas de música');
      return;
    }
    setFolderError('');
    setFolderModal({
      mode: 'edit',
      id: folder.id,
      name: folder.name,
      description: folder.description || '',
      color: folder.color || 'emerald'
    });
  };

  const handleSaveFolderModal = async (e) => {
    e.preventDefault();
    if (!folderModal || savingFolderRef.current) return;

    const cleanName = folderModal.name.trim();
    if (!cleanName) {
      setFolderError('Escribe un nombre para la carpeta.');
      return;
    }

    const normalizedNew = cleanName.toLowerCase();
    if (normalizedNew === UNIVERSE_FOLDER.name.toLowerCase()) {
      setFolderError('Ese nombre está reservado para la carpeta oficial Nuestro Universo.');
      return;
    }

    const hasDuplicateName = customFolders.some(f => {
      if (folderModal.mode === 'edit' && f.id === folderModal.id) return false;
      return (f.name || '').trim().toLowerCase() === normalizedNew;
    });

    if (hasDuplicateName) {
      setFolderError('Ya existe una carpeta con ese nombre. Elige otro nombre.');
      return;
    }

    savingFolderRef.current = true;
    setIsSavingFolder(true);
    setFolderError('');

    try {
      let updatedFolders;
      let focusId = selectedFolderId;

      if (folderModal.mode === 'create') {
        const newFolder = {
          id: `fld_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: cleanName,
          description: (folderModal.description || '').trim(),
          color: folderModal.color || 'emerald',
          createdAt: Date.now()
        };
        updatedFolders = [...customFolders, newFolder];
        focusId = newFolder.id;
      } else {
        updatedFolders = customFolders.map(f =>
          f.id === folderModal.id
            ? {
                ...f,
                name: cleanName,
                description: (folderModal.description || '').trim(),
                color: folderModal.color || f.color
              }
            : f
        );
      }

      // Deduplicación de seguridad por ID
      const seenIds = new Set();
      updatedFolders = updatedFolders.filter(f => {
        if (!f?.id || seenIds.has(f.id)) return false;
        seenIds.add(f.id);
        return true;
      });

      setFormData(prev => ({ ...prev, musicFolders: updatedFolders }));
      setSelectedFolderId(focusId);
      setFolderModal(null);

      if (autoSavePlaylist) {
        await autoSavePlaylist(undefined, undefined, updatedFolders);
      }
    } finally {
      savingFolderRef.current = false;
      setIsSavingFolder(false);
    }
  };

  const requestDeleteFolder = (folder) => {
    if (isCollaborator || folder.isSystem) return;
    if (isExpired) {
      if (onExpiredAction) onExpiredAction('eliminar carpetas de música');
      return;
    }

    const tracksInFolder = indexedAudios.filter(a => a._folderId === folder.id);
    setDeleteModal({
      type: 'single_audio',
      title: '¿Eliminar Carpeta?',
      message:
        tracksInFolder.length > 0
          ? `¿Deseas eliminar "${folder.name}"? Sus ${tracksInFolder.length} pista(s) se moverán a "Nuestro Universo" para que no pierdas ningún archivo.`
          : `¿Seguro que deseas eliminar la carpeta "${folder.name}"?`,
      onConfirm: async () => {
        const updatedFolders = customFolders.filter(f => f.id !== folder.id);
        const updatedAudios = allAudios.map(a =>
          (a.folderId === folder.id ? { ...a, folderId: 'universe' } : a)
        );

        setFormData(prev => ({
          ...prev,
          musicFolders: updatedFolders,
          customAudios: updatedAudios
        }));
        if (selectedFolderId === folder.id) setSelectedFolderId('universe');
        if (playerQueueFolderId === folder.id) setPlayerQueueFolderId('universe');
        setDeleteModal(null);

        if (autoSavePlaylist) {
          await autoSavePlaylist(updatedAudios, undefined, updatedFolders);
        }
      }
    });
  };

  // --- PISTAS CRUD ---
  const startRenameTrack = (audio) => {
    if (isCollaborator) return;
    setEditingTrackKey(audio._key);
    setEditingTrackName(audio.name || '');
  };

  const commitRenameTrack = (globalIdx) => {
    const clean = editingTrackName.trim();
    if (clean) {
      setFormData(prev => ({
        ...prev,
        customAudios: (prev.customAudios || []).map((a, i) =>
          i === globalIdx ? { ...a, name: clean } : a
        )
      }));
    }
    setEditingTrackKey(null);
  };

  const handleAddSpotifyTrack = async () => {
    if (isCollaborator || addingSpotifyRef.current) return;
    if (isExpired) {
      if (onExpiredAction) onExpiredAction('añadir música a tu playlist');
      return;
    }
    const val = spotifyInput.trim();
    if (!val || !val.includes('spotify')) return;

    addingSpotifyRef.current = true;
    try {
      const newItem = {
        id: `sp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        url: val,
        name: spotifyTitleInput.trim() || 'Canción de Spotify',
        isSpotify: true,
        folderId: activeFolder.id,
        createdAt: Date.now()
      };

      const updatedAudios = [...allAudios, newItem];
      setFormData(prev => ({ ...prev, customAudios: updatedAudios }));
      setSpotifyInput('');
      setSpotifyTitleInput('');
      setShowSpotifyBox(false);

      if (autoSavePlaylist) {
        await autoSavePlaylist(updatedAudios, undefined, customFolders);
      }
    } finally {
      addingSpotifyRef.current = false;
    }
  };

  const handleMoveTrackToFolder = async (globalIdx, newFolderId) => {
    if (isCollaborator) return;
    if (isExpired) {
      if (onExpiredAction) onExpiredAction('mover pistas entre carpetas');
      return;
    }

    const updatedAudios = allAudios.map((a, i) =>
      i === globalIdx ? { ...a, folderId: newFolderId } : a
    );
    setFormData(prev => ({ ...prev, customAudios: updatedAudios }));

    if (autoSavePlaylist) {
      const firstUniverse = updatedAudios.find(a => !a.folderId || a.folderId === 'universe');
      await autoSavePlaylist(updatedAudios, firstUniverse?.url || '');
    }
  };

  const handleReorderInActiveFolder = (sourceKey, targetKey) => {
    if (isCollaborator || !sourceKey || !targetKey || sourceKey === targetKey) return;

    const currentFolderList = [...folderAudios];
    const fromPos = currentFolderList.findIndex(a => a._key === sourceKey);
    const toPos = currentFolderList.findIndex(a => a._key === targetKey);
    if (fromPos === -1 || toPos === -1) return;

    const [moved] = currentFolderList.splice(fromPos, 1);
    currentFolderList.splice(toPos, 0, moved);

    const reorderedClean = currentFolderList.map(item => {
      const copy = { ...item };
      delete copy._globalIdx;
      delete copy._key;
      delete copy._folderId;
      delete copy._isSpotify;
      return copy;
    });

    let cursor = 0;
    const updatedGlobal = allAudios.map((audio) => {
      if (getAudioFolderId(audio) === activeFolder.id) {
        return reorderedClean[cursor++];
      }
      return audio;
    });

    setFormData(prev => ({ ...prev, customAudios: updatedGlobal }));
  };

  const handleDeleteTrack = (trackItem) => {
    if (isCollaborator) return;
    if (isExpired) {
      if (onExpiredAction) onExpiredAction('eliminar canciones de tu playlist');
      return;
    }

    setDeleteModal({
      type: 'single_audio',
      title: '¿Eliminar Pista?',
      message: `¿Seguro que deseas eliminar "${trackItem.name || 'esta pista'}" de "${activeFolder.name}"?`,
      onConfirm: async () => {
        const audioToDelete = allAudios[trackItem._globalIdx];
        const updatedAudios = allAudios.filter((_, i) => i !== trackItem._globalIdx);

        if (currentTrackKey === trackItem._key && playerAudioRef.current) {
          playerAudioRef.current.pause();
          setIsPlaying(false);
          setCurrentTrackKey(null);
        }

        setFormData(prev => ({ ...prev, customAudios: updatedAudios }));
        setDeleteModal(null);

        if (setTotalBytes && audioToDelete?.bytes) {
          setTotalBytes(prev => Math.max(0, prev - audioToDelete.bytes));
        }

        if (autoSavePlaylist) {
          const firstUniverse = updatedAudios.find(a => !a.folderId || a.folderId === 'universe');
          autoSavePlaylist(updatedAudios, firstUniverse?.url || '');
        }

        let pubId = audioToDelete?.public_id;
        if (!pubId && audioToDelete?.url && audioToDelete.url.includes('Produccion/users/')) {
          pubId = audioToDelete.url.substring(audioToDelete.url.indexOf('Produccion/users/')).split('?')[0];
        }

        if (pubId && !audioToDelete?.isSpotify) {
          try {
            const token = await user.getIdToken();
            const apiUrl = (import.meta.env.VITE_API_URL || 'http://localhost:8787').replace(/\/+$/, '');
            fetch(`${apiUrl}/api/images/delete`, {
              method: 'POST',
              headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
              body: JSON.stringify({ public_id: `r2|${pubId}` })
            }).catch(console.error);
          } catch (err) {
            console.error(err);
          }
        }
      }
    });
  };

  const folderBytesTotal = useMemo(
    () => folderAudios.reduce((sum, a) => sum + (a.bytes || a.size || 0), 0),
    [folderAudios]
  );

  const isPlanFree = planData?.id === 'free' || planData?.id === 'gratis';
  const isThisFolderPlaying = isPlaying && playerQueueFolderId === activeFolder.id;
  const storagePct = Math.min(100, Math.max(0, (((totalBytes || 0) / (planData?.maxBytes || 1)) * 100)));
  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div className={`animate-fadeIn ${currentTrack ? 'pb-40 md:pb-28' : 'pb-12'}`}>
      <audio
        ref={playerAudioRef}
        preload="metadata"
        onTimeUpdate={(e) => {
          setCurrentTime(e.currentTarget.currentTime || 0);
          if (e.currentTarget.duration && !isNaN(e.currentTarget.duration)) {
            setDuration(e.currentTarget.duration);
          }
        }}
        onLoadedMetadata={(e) => {
          if (e.currentTarget.duration && !isNaN(e.currentTarget.duration)) {
            setDuration(e.currentTarget.duration);
          }
        }}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => handleNextTrack(true)}
      />

      {/* BARRA SUPERIOR COMPACTA: TÍTULO + CUOTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-[#1DB954] to-emerald-400 flex items-center justify-center text-black shadow-[0_0_20px_rgba(29,185,84,0.3)] shrink-0">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.3">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3" />
            </svg>
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-white leading-tight">Tu Música</h2>
            <p className="text-xs text-gray-400">Nuestro Universo y tus carpetas estilo Spotify</p>
          </div>
        </div>

        {/* Medidor de almacenamiento minimalista */}
        <div className="flex items-center gap-3 bg-white/[0.03] border border-white/10 rounded-full px-4 py-2 self-start sm:self-auto">
          <span className="text-[11px] font-mono text-gray-300 whitespace-nowrap">
            <strong className="text-white">{((totalBytes || 0) / (1024 * 1024)).toFixed(1)}</strong> / {((planData?.maxBytes || 0) / (1024 * 1024)).toFixed(0)} MB
          </span>
          <div className="w-20 h-1.5 bg-gray-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-[#1DB954] rounded-full transition-all duration-300"
              style={{ width: `${storagePct}%` }}
            />
          </div>
        </div>
      </div>

      {/* NAVEGACIÓN MÓVIL RÁPIDA (PILLS HORIZONTALES: EVITA SCROLL LARGO EN CELULAR) */}
      <div className="flex lg:hidden items-center gap-2 overflow-x-auto pb-3 mb-2 scrollbar-none">
        {allFolders.map((folder) => {
          const isSelected = selectedFolderId === folder.id;
          const theme = FOLDER_THEMES[folder.color] || FOLDER_THEMES.emerald;
          const isNow = isPlaying && playerQueueFolderId === folder.id;

          return (
            <button
              key={folder.id}
              type="button"
              onClick={() => setSelectedFolderId(folder.id)}
              className={`px-3.5 py-2 rounded-full text-xs font-bold flex items-center gap-2 whitespace-nowrap border transition-all shrink-0 cursor-pointer ${
                isSelected
                  ? 'bg-white text-black border-white shadow-md'
                  : 'bg-[#121216] text-gray-300 border-white/10 hover:border-white/25'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${isNow ? 'bg-[#1DB954] animate-pulse' : theme.dot}`} />
              <span>{folder.name}</span>
              <span className={`text-[10px] font-mono ${isSelected ? 'text-black/60' : 'text-gray-500'}`}>
                {folderCounts[folder.id] || 0}
              </span>
            </button>
          );
        })}

        {!isCollaborator && (
          <button
            type="button"
            onClick={() => openCreateFolderModal()}
            className="px-3.5 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 whitespace-nowrap border border-dashed border-emerald-500/50 bg-emerald-500/10 text-emerald-300 shrink-0 cursor-pointer"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
            </svg>
            Nueva carpeta
          </button>
        )}
      </div>

      {/* WORKSPACE PRINCIPAL ESTILO SPOTIFY */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">

        {/* SIDEBAR IZQUIERDO SOLO DESKTOP: TU BIBLIOTECA (UN SOLO BOTÓN "+" LIMPIO) */}
        <aside className="hidden lg:flex lg:col-span-4 bg-[#111115] border border-white/10 rounded-3xl p-4 flex-col gap-3 shadow-xl sticky top-4">
          <div className="flex items-center justify-between px-2 pt-1 pb-2 border-b border-white/10">
            <span className="text-xs font-bold uppercase tracking-widest text-gray-400">
              Tu Biblioteca
            </span>

            {!isCollaborator && (
              <button
                type="button"
                onClick={() => openCreateFolderModal()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.06] hover:bg-[#1DB954] text-gray-200 hover:text-black text-xs font-bold transition-all cursor-pointer active:scale-95"
                title="Crear nueva carpeta de música"
              >
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                </svg>
                Nueva carpeta
              </button>
            )}
          </div>

          {/* Carpeta 1 Fija: Nuestro Universo */}
          <button
            type="button"
            onClick={() => setSelectedFolderId('universe')}
            className={`w-full text-left p-2.5 rounded-2xl transition-all flex items-center gap-3 cursor-pointer ${
              selectedFolderId === 'universe'
                ? 'bg-white/[0.09] ring-1 ring-pink-500/40'
                : 'hover:bg-white/[0.04]'
            }`}
          >
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-purple-600 via-pink-500 to-indigo-600 flex items-center justify-center shrink-0 shadow-md relative">
              <svg className="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z" />
              </svg>
              {isPlaying && playerQueueFolderId === 'universe' && (
                <span className="absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full bg-[#1DB954] border-2 border-[#111115] animate-pulse" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <span className={`font-bold text-sm block truncate ${isPlaying && playerQueueFolderId === 'universe' ? 'text-[#1DB954]' : 'text-white'}`}>
                Nuestro Universo
              </span>
              <span className="text-[11px] text-pink-300/80 block truncate">
                Scroll Infinito · {folderCounts.universe || 0} {folderCounts.universe === 1 ? 'pista' : 'pistas'}
              </span>
            </div>
          </button>

          {/* Separador sutil + Carpetas Personalizadas */}
          <div className="pt-2 border-t border-white/5 space-y-1.5">
            {customFolders.length === 0 ? (
              <div className="px-3 py-4 rounded-2xl bg-black/30 border border-white/5 text-left">
                <p className="text-xs font-semibold text-gray-300 mb-1">
                  Modo Spotify personal
                </p>
                <p className="text-[11px] text-gray-500 leading-relaxed">
                  Usa <strong className="text-gray-300">Nueva carpeta</strong> arriba para separar tus audios o playlists sin que suenen en el Scroll Infinito.
                </p>
                {!isCollaborator && (
                  <div className="flex flex-wrap gap-1.5 mt-3">
                    {FOLDER_SUGGESTIONS.slice(0, 3).map((sug) => (
                      <button
                        key={sug}
                        type="button"
                        onClick={() => openCreateFolderModal(sug)}
                        className="px-2.5 py-1 rounded-full bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-[10px] text-gray-300 hover:text-white transition-colors cursor-pointer"
                      >
                        + {sug}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-1 max-h-[420px] overflow-y-auto pr-1">
                {customFolders.map((folder) => {
                  const theme = FOLDER_THEMES[folder.color] || FOLDER_THEMES.emerald;
                  const isSelected = selectedFolderId === folder.id;
                  const isNow = isPlaying && playerQueueFolderId === folder.id;
                  const count = folderCounts[folder.id] || 0;

                  return (
                    <button
                      key={folder.id}
                      type="button"
                      onClick={() => setSelectedFolderId(folder.id)}
                      className={`w-full text-left p-2.5 rounded-2xl transition-all flex items-center gap-3 cursor-pointer ${
                        isSelected
                          ? `bg-white/[0.09] ring-1 ${theme.ring}`
                          : 'hover:bg-white/[0.04]'
                      }`}
                    >
                      <div className={`w-11 h-11 rounded-xl bg-gradient-to-br ${theme.cover} flex items-center justify-center shrink-0 shadow-sm relative`}>
                        <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2z" />
                        </svg>
                        {isNow && (
                          <span className="absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full bg-[#1DB954] border-2 border-[#111115] animate-pulse" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <span className={`font-bold text-sm block truncate ${isNow ? 'text-[#1DB954]' : 'text-white'}`}>
                          {folder.name}
                        </span>
                        <span className="text-[11px] text-gray-400 block truncate">
                          Playlist · {count} {count === 1 ? 'pista' : 'pistas'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </aside>

        {/* PANEL PRINCIPAL: CARPETA ACTIVA */}
        <section className="lg:col-span-8 bg-[#111115] border border-white/10 rounded-3xl overflow-hidden shadow-2xl">

          {/* CABECERA ESTILO SPOTIFY */}
          <div className={`bg-gradient-to-b ${activeTheme.gradient} p-5 sm:p-7 border-b border-white/10`}>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="flex items-center sm:items-end gap-4 min-w-0">
                <div className={`w-20 h-20 sm:w-28 sm:h-28 rounded-2xl bg-gradient-to-br ${activeTheme.cover} shadow-[0_12px_35px_rgba(0,0,0,0.55)] flex items-center justify-center shrink-0 border border-white/15`}>
                  {activeFolder.isSystem ? (
                    <svg className="w-10 h-10 sm:w-12 sm:h-12 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.7">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z" />
                    </svg>
                  ) : (
                    <svg className="w-10 h-10 sm:w-12 sm:h-12 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.7">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3" />
                    </svg>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider border mb-1.5 ${activeTheme.badge}`}>
                    {activeFolder.isSystem ? 'Scroll Infinito · Universo' : 'Carpeta · Estilo Spotify'}
                  </span>
                  <h3 className="text-xl sm:text-3xl font-black text-white tracking-tight truncate">
                    {activeFolder.name}
                  </h3>
                  <p className="text-xs text-gray-300/90 mt-1 line-clamp-2">
                    {activeFolder.description || `${folderAudios.length} pistas · ${(folderBytesTotal / (1024 * 1024)).toFixed(1)} MB`}
                  </p>
                </div>
              </div>

              {/* Acciones sutiles de la carpeta personalizada (Editar / Borrar) */}
              {!activeFolder.isSystem && !isCollaborator && (
                <div className="flex items-center gap-1.5 self-end sm:self-start shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditFolderModal(activeFolder)}
                    className="p-2 rounded-full bg-black/35 hover:bg-white/15 border border-white/10 text-gray-300 hover:text-white transition-colors cursor-pointer"
                    title="Editar nombre o color de carpeta"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    onClick={() => requestDeleteFolder(activeFolder)}
                    className="p-2 rounded-full bg-black/35 hover:bg-red-500/20 border border-white/10 text-gray-300 hover:text-red-400 transition-colors cursor-pointer"
                    title="Eliminar carpeta"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                </div>
              )}
            </div>

            {/* BARRA DE CONTROLES LIMPIA: PLAY + SHUFFLE (IZQ) / AÑADIR AUDIO O SPOTIFY (DER) */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  disabled={folderAudios.length === 0}
                  onClick={() => handlePlayFolder(activeFolder.id, false)}
                  className={`w-12 h-12 rounded-full flex items-center justify-center transition-all cursor-pointer active:scale-95 ${
                    folderAudios.length === 0
                      ? 'bg-white/10 text-gray-500 cursor-not-allowed'
                      : 'bg-[#1DB954] hover:bg-[#1ed760] hover:scale-105 text-black shadow-[0_6px_22px_rgba(29,185,84,0.4)]'
                  }`}
                  title={isThisFolderPlaying ? 'Pausar' : 'Reproducir carpeta'}
                >
                  {isThisFolderPlaying ? (
                    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
                    </svg>
                  ) : (
                    <svg className="w-5 h-5 ml-0.5" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M8 5v14l11-7z" />
                    </svg>
                  )}
                </button>

                {folderAudios.some(a => !a._isSpotify) && (
                  <button
                    type="button"
                    onClick={() => handlePlayFolder(activeFolder.id, true)}
                    className={`p-2.5 rounded-full border transition-all cursor-pointer active:scale-95 ${
                      isShuffle && playerQueueFolderId === activeFolder.id
                        ? 'bg-[#1DB954]/20 border-[#1DB954]/50 text-[#1DB954]'
                        : 'bg-black/35 hover:bg-white/10 border-white/10 text-gray-300 hover:text-white'
                    }`}
                    title="Reproducir en aleatorio"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5" />
                    </svg>
                  </button>
                )}

                <span className="text-xs font-mono text-gray-400 hidden sm:inline ml-1">
                  {folderAudios.length} {folderAudios.length === 1 ? 'pista' : 'pistas'} · {(folderBytesTotal / (1024 * 1024)).toFixed(1)} MB
                </span>
              </div>

              {!isCollaborator && (
                <div className="flex items-center gap-2">
                  {isPlanFree ? (
                    <span className="px-3 py-2 rounded-full bg-black/40 border border-white/10 text-gray-400 text-xs flex items-center gap-1.5">
                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                      </svg>
                      MP3 Premium
                    </span>
                  ) : (
                    <label
                      className={`px-4 py-2 rounded-full text-xs font-bold flex items-center gap-2 transition-all cursor-pointer active:scale-95 ${
                        uploading
                          ? 'bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 pointer-events-none'
                          : 'bg-white text-black hover:bg-gray-200 shadow-md'
                      }`}
                    >
                      <input
                        type="file"
                        accept="audio/*"
                        multiple
                        disabled={uploading}
                        onClick={(e) => {
                          if (isExpired) {
                            e.preventDefault();
                            if (onExpiredAction) onExpiredAction('subir canciones en MP3 o WAV');
                          }
                        }}
                        onChange={(e) => handleAudioUpload(e, activeFolder.id)}
                        className="hidden"
                      />
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.3">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                      </svg>
                      {uploading ? 'Subiendo...' : 'Subir audio'}
                    </label>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowSpotifyBox(prev => !prev)}
                    className={`px-3.5 py-2 rounded-full border text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 ${
                      showSpotifyBox
                        ? 'bg-[#1DB954]/20 border-[#1DB954]/60 text-[#1DB954]'
                        : 'bg-black/40 hover:bg-white/10 border-white/15 text-gray-200'
                    }`}
                    title="Pegar enlace de Spotify"
                  >
                    <svg className="w-4 h-4 text-[#1DB954]" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.24 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.6.18-1.2.72-1.381 4.26-1.261 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.54-1.02.72-1.56.3z" />
                    </svg>
                    <span className="hidden sm:inline">Spotify</span>
                  </button>
                </div>
              )}
            </div>

            {/* CAJA INLINE SPOTIFY */}
            {!isCollaborator && showSpotifyBox && (
              <div className="mt-4 p-3 rounded-2xl bg-black/60 border border-[#1DB954]/35 flex flex-col sm:flex-row gap-2 animate-fadeIn">
                <input
                  type="text"
                  value={spotifyTitleInput}
                  onChange={(e) => setSpotifyTitleInput(e.target.value)}
                  placeholder="Nombre (opcional)"
                  className="sm:w-44 bg-black/80 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:border-[#1DB954] outline-none"
                />
                <input
                  type="text"
                  value={spotifyInput}
                  onChange={(e) => setSpotifyInput(e.target.value)}
                  placeholder="https://open.spotify.com/track/..."
                  className="flex-1 bg-black/80 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:border-[#1DB954] outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddSpotifyTrack}
                  className="px-4 py-2 rounded-xl bg-[#1DB954] hover:bg-[#1ed760] text-black font-bold text-xs transition-colors whitespace-nowrap cursor-pointer"
                >
                  Añadir
                </button>
              </div>
            )}

            {/* SWITCH AUTOPLAY DISCRETO SOLO EN NUESTRO UNIVERSO */}
            {activeFolder.isSystem && !isCollaborator && (
              <div className="mt-4 pt-3.5 border-t border-white/10 flex items-center justify-between gap-3">
                <span className="text-xs text-gray-300 flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full ${formData.musicAutoplay !== false ? 'bg-[#1DB954]' : 'bg-gray-600'}`} />
                  Iniciar música automáticamente al entrar a Nuestro Universo
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={formData.musicAutoplay !== false}
                  onClick={() => {
                    if (isExpired) {
                      if (onExpiredAction) onExpiredAction('cambiar configuración de música');
                      return;
                    }
                    setFormData(prev => ({ ...prev, musicAutoplay: prev.musicAutoplay === false }));
                  }}
                  className={`w-11 h-6 rounded-full transition-colors duration-200 relative p-0.5 cursor-pointer shrink-0 ${
                    formData.musicAutoplay !== false ? 'bg-[#1DB954]' : 'bg-gray-700'
                  }`}
                >
                  <div
                    className={`bg-white w-5 h-5 rounded-full shadow transition-transform duration-200 ${
                      formData.musicAutoplay !== false ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            )}
          </div>

          {/* MINI EMBED SPOTIFY ACTIVO */}
          {activeSpotifyEmbed && (
            <div className="px-4 sm:px-6 pt-4">
              <div className="rounded-2xl bg-black/65 border border-[#1DB954]/30 p-3">
                <div className="flex items-center justify-between mb-2 px-1">
                  <span className="text-xs font-bold text-[#1DB954] truncate">
                    Spotify · <span className="text-white">{activeSpotifyEmbed.name}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveSpotifyEmbed(null)}
                    className="text-xs text-gray-400 hover:text-white px-2 py-0.5 rounded hover:bg-white/10 cursor-pointer"
                  >
                    Cerrar
                  </button>
                </div>
                <iframe
                  src={activeSpotifyEmbed.url}
                  width="100%"
                  height="80"
                  frameBorder="0"
                  allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                  loading="lazy"
                  style={{ borderRadius: '12px' }}
                />
              </div>
            </div>
          )}

          {/* BUSCADOR RÁPIDO SI HAY MÁS DE 4 PISTAS */}
          {folderAudios.length > 4 && (
            <div className="px-4 sm:px-6 pt-4">
              <div className="relative">
                <svg className="w-4 h-4 text-gray-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`Buscar en ${activeFolder.name}...`}
                  className="w-full bg-white/[0.04] border border-white/10 focus:border-white/25 rounded-xl pl-10 pr-4 py-2 text-xs text-white placeholder-gray-500 outline-none"
                />
              </div>
            </div>
          )}

          {/* LISTA DE PISTAS ESTILO SPOTIFY (CLIC EN LA FILA REPRODUCE DIRECTO) */}
          <div className="p-3 sm:p-5">
            {folderAudios.length === 0 ? (
              <div className="py-12 px-4 text-center rounded-2xl border border-dashed border-white/10 bg-black/25 flex flex-col items-center">
                <p className="text-sm font-bold text-white">Carpeta vacía</p>
                <p className="text-xs text-gray-400 mt-1 max-w-sm">
                  {activeFolder.isSystem
                    ? 'Usa "Subir audio" o "Spotify" arriba para armar la banda sonora de tu Scroll Infinito.'
                    : 'Usa "Subir audio" o "Spotify" arriba para agregar tus audios o canciones a esta carpeta.'}
                </p>
              </div>
            ) : visibleAudios.length === 0 ? (
              <p className="text-center text-xs text-gray-500 py-8">
                No se encontraron pistas que coincidan con "{searchQuery}".
              </p>
            ) : (
              <div className="space-y-1">
                {visibleAudios.map((audio, localIdx) => {
                  const isCurrent = currentTrackKey === audio._key && playerQueueFolderId === activeFolder.id;
                  const isTrackPlaying = isCurrent && isPlaying;
                  const isEditingThis = editingTrackKey === audio._key;

                  return (
                    <div
                      key={audio._key}
                      draggable={!isCollaborator && !isEditingThis && !searchQuery}
                      onDragStart={(e) => {
                        if (isCollaborator || isEditingThis) return;
                        setDraggedKey(audio._key);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragOver={(e) => {
                        if (isCollaborator || isEditingThis) return;
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (isCollaborator || isEditingThis) return;
                        handleReorderInActiveFolder(draggedKey, audio._key);
                        setDraggedKey(null);
                      }}
                      onDragEnd={() => setDraggedKey(null)}
                      onClick={() => {
                        if (!isEditingThis) playTrackItem(audio, activeFolder.id);
                      }}
                      className={`flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all group cursor-pointer select-none ${
                        isCurrent
                          ? 'bg-white/[0.09]'
                          : 'hover:bg-white/[0.05]'
                      } ${draggedKey === audio._key ? 'opacity-40 ring-1 ring-[#1DB954]' : ''}`}
                    >
                      {/* Columna # / Ecualizador animado / Play al hover (Idéntico a Spotify) */}
                      <div className="w-8 h-8 flex items-center justify-center shrink-0">
                        {isTrackPlaying ? (
                          <>
                            <div className="flex items-end gap-[2.5px] h-3.5 group-hover:hidden">
                              <span className="w-[2.5px] bg-[#1DB954] rounded-full animate-[pulse_0.65s_ease-in-out_infinite]" style={{ height: '65%' }} />
                              <span className="w-[2.5px] bg-[#1DB954] rounded-full animate-[pulse_0.8s_ease-in-out_infinite_0.15s]" style={{ height: '100%' }} />
                              <span className="w-[2.5px] bg-[#1DB954] rounded-full animate-[pulse_0.7s_ease-in-out_infinite_0.3s]" style={{ height: '50%' }} />
                            </div>
                            <svg className="w-4 h-4 text-[#1DB954] hidden group-hover:block" fill="currentColor" viewBox="0 0 24 24">
                              <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
                            </svg>
                          </>
                        ) : (
                          <>
                            <span className={`text-xs font-mono group-hover:hidden ${isCurrent ? 'text-[#1DB954] font-bold' : 'text-gray-500'}`}>
                              {audio._isSpotify ? (
                                <svg className="w-4 h-4 text-[#1DB954]" fill="currentColor" viewBox="0 0 24 24">
                                  <path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.24 1.02z" />
                                </svg>
                              ) : (
                                localIdx + 1
                              )}
                            </span>
                            <svg className="w-4 h-4 text-white hidden group-hover:block ml-0.5" fill="currentColor" viewBox="0 0 24 24">
                              <path d="M8 5v14l11-7z" />
                            </svg>
                          </>
                        )}
                      </div>

                      {/* Título (Texto limpio por defecto, edición inline bajo demanda) */}
                      <div className="min-w-0 flex-1">
                        {isEditingThis ? (
                          <input
                            type="text"
                            autoFocus
                            value={editingTrackName}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => setEditingTrackName(e.target.value)}
                            onBlur={() => commitRenameTrack(audio._globalIdx)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitRenameTrack(audio._globalIdx);
                              if (e.key === 'Escape') setEditingTrackKey(null);
                            }}
                            className="w-full bg-black/80 border border-[#1DB954] rounded-lg px-2.5 py-1 text-sm font-semibold text-white outline-none"
                          />
                        ) : (
                          <p className={`text-sm font-semibold truncate ${isCurrent ? 'text-[#1DB954]' : 'text-white'}`}>
                            {audio.name || `Pista ${localIdx + 1}`}
                          </p>
                        )}
                        <div className="flex items-center gap-2 text-[11px] text-gray-500 mt-0.5">
                          <span>{audio._isSpotify ? 'Spotify' : 'Audio'}</span>
                          {audio.bytes ? (
                            <>
                              <span>•</span>
                              <span className="font-mono">{(audio.bytes / (1024 * 1024)).toFixed(1)} MB</span>
                            </>
                          ) : null}
                        </div>
                      </div>

                      {/* Controles secundarios de pista (detienen la propagación del clic para no interrumpir la reproducción) */}
                      {!isCollaborator && (
                        <div
                          className="flex items-center gap-1 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {allFolders.length > 1 && (
                            <select
                              value={audio._folderId}
                              onChange={(e) => handleMoveTrackToFolder(audio._globalIdx, e.target.value)}
                              className="bg-black/60 border border-white/10 hover:border-white/25 rounded-lg px-2 py-1 text-[11px] text-gray-300 outline-none max-w-[115px] truncate cursor-pointer opacity-80 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition-opacity"
                              title="Mover pista a otra carpeta"
                            >
                              {allFolders.map(f => (
                                <option key={f.id} value={f.id} className="bg-[#111] text-white">
                                  {f.id === 'universe' ? '✨ Universo' : f.name}
                                </option>
                              ))}
                            </select>
                          )}

                          <button
                            type="button"
                            onClick={() => startRenameTrack(audio)}
                            className="p-1.5 rounded-lg text-gray-500 hover:text-white hover:bg-white/10 opacity-75 sm:opacity-0 sm:group-hover:opacity-100 transition-all cursor-pointer"
                            title="Renombrar pista"
                          >
                            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                            </svg>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteTrack(audio)}
                            className="p-1.5 rounded-lg text-gray-500 hover:text-red-400 hover:bg-red-500/10 opacity-75 sm:opacity-0 sm:group-hover:opacity-100 transition-all cursor-pointer"
                            title="Eliminar pista"
                          >
                            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                            </svg>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* REPRODUCTOR INFERIOR FIJO ESTILO SPOTIFY */}
      {currentTrack && (
        <div className="fixed bottom-20 md:bottom-4 left-1/2 -translate-x-1/2 w-[calc(100%-1.5rem)] max-w-5xl z-[90] animate-fadeIn">
          <div className="bg-[#141419]/95 backdrop-blur-2xl border border-white/15 rounded-2xl px-4 py-3 shadow-[0_14px_50px_rgba(0,0,0,0.85)]">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">

              {/* Izquierda: Carátula + Info */}
              <div className="md:col-span-4 flex items-center gap-3 min-w-0">
                <div className={`w-11 h-11 rounded-xl bg-gradient-to-br ${playingTheme.cover} flex items-center justify-center shrink-0 shadow-md`}>
                  <div className={`w-6 h-6 rounded-full border-2 border-white/80 flex items-center justify-center ${isPlaying ? 'animate-[spin_4s_linear_infinite]' : ''}`}>
                    <div className="w-1.5 h-1.5 rounded-full bg-white" />
                  </div>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-white truncate">
                    {currentTrack.name || 'Sin título'}
                  </p>
                  <p className="text-[11px] text-gray-400 truncate flex items-center gap-1.5">
                    <span className={`w-1.5 h-1.5 rounded-full ${playingTheme.dot}`} />
                    {playingFolder?.name || 'Playlist'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (playerAudioRef.current) playerAudioRef.current.pause();
                    setIsPlaying(false);
                    setCurrentTrackKey(null);
                  }}
                  className="md:hidden p-1.5 text-gray-400 hover:text-white rounded-lg cursor-pointer"
                  title="Cerrar reproductor"
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              {/* Centro: Controles + Barra de progreso clickeable estilo Spotify */}
              <div className="md:col-span-5 flex flex-col items-center gap-1.5">
                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={() => setIsShuffle(prev => !prev)}
                    className={`p-1 rounded-full transition-colors cursor-pointer ${
                      isShuffle ? 'text-[#1DB954]' : 'text-gray-400 hover:text-white'
                    }`}
                    title={isShuffle ? 'Aleatorio activado' : 'Activar aleatorio'}
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5" />
                    </svg>
                  </button>

                  <button
                    type="button"
                    onClick={handlePrevTrack}
                    className="p-1 text-gray-300 hover:text-white transition-colors cursor-pointer active:scale-95"
                    title="Anterior"
                  >
                    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M6 6h2v12H6zm3.5 6l8.5 6V6z" />
                    </svg>
                  </button>

                  <button
                    type="button"
                    onClick={handleTogglePlayPause}
                    className="w-9 h-9 rounded-full bg-white hover:scale-105 active:scale-95 text-black flex items-center justify-center transition-all shadow-md cursor-pointer"
                    title={isPlaying ? 'Pausar' : 'Reproducir'}
                  >
                    {isPlaying ? (
                      <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                        <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
                      </svg>
                    ) : (
                      <svg className="w-4 h-4 ml-0.5" fill="currentColor" viewBox="0 0 24 24">
                        <path d="M8 5v14l11-7z" />
                      </svg>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleNextTrack(false)}
                    className="p-1 text-gray-300 hover:text-white transition-colors cursor-pointer active:scale-95"
                    title="Siguiente"
                  >
                    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z" />
                    </svg>
                  </button>

                  <button
                    type="button"
                    onClick={cycleRepeatMode}
                    className={`p-1 rounded-full transition-colors relative cursor-pointer ${
                      repeatMode !== 'off' ? 'text-[#1DB954]' : 'text-gray-400 hover:text-white'
                    }`}
                    title={
                      repeatMode === 'off'
                        ? 'Repetir desactivado'
                        : repeatMode === 'all'
                          ? 'Repitiendo carpeta'
                          : 'Repitiendo esta pista'
                    }
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                    </svg>
                    {repeatMode === 'one' && (
                      <span className="absolute -top-0.5 -right-0.5 text-[8px] font-black bg-[#1DB954] text-black w-3 h-3 rounded-full flex items-center justify-center">
                        1
                      </span>
                    )}
                  </button>
                </div>

                {/* Barra de progreso interactiva custom estilo Spotify */}
                <div className="w-full flex items-center gap-2 text-[10px] font-mono text-gray-400">
                  <span className="w-8 text-right">{formatDuration(currentTime)}</span>
                  <div
                    onClick={handleProgressBarClick}
                    className="flex-1 h-4 flex items-center cursor-pointer group/bar"
                    title="Haz clic para adelantar o retroceder"
                  >
                    <div className="w-full h-1 group-hover/bar:h-1.5 bg-white/15 rounded-full overflow-hidden transition-all relative">
                      <div
                        className="h-full bg-white group-hover/bar:bg-[#1DB954] rounded-full transition-colors"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </div>
                  <span className="w-8">{duration > 0 ? formatDuration(duration) : '--:--'}</span>
                </div>
              </div>

              {/* Derecha: Volumen & Cerrar */}
              <div className="hidden md:flex md:col-span-3 items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsMuted(prev => !prev)}
                  className="p-1.5 text-gray-400 hover:text-white transition-colors cursor-pointer"
                  title={isMuted ? 'Activar sonido' : 'Silenciar'}
                >
                  {isMuted || volume === 0 ? (
                    <svg className="w-4 h-4 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2" />
                    </svg>
                  ) : (
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
                    </svg>
                  )}
                </button>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.02"
                  value={isMuted ? 0 : volume}
                  onChange={(e) => {
                    setIsMuted(false);
                    setVolume(Number(e.target.value));
                  }}
                  className="w-20 h-1 accent-[#1DB954] bg-white/15 rounded-full cursor-pointer"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (playerAudioRef.current) playerAudioRef.current.pause();
                    setIsPlaying(false);
                    setCurrentTrackKey(null);
                  }}
                  className="p-1.5 text-gray-500 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
                  title="Cerrar reproductor"
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

            </div>
          </div>
        </div>
      )}

      {/* MODAL CREAR / EDITAR CARPETA */}
      {folderModal && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
          <form
            onSubmit={handleSaveFolderModal}
            className="bg-[#15151a] border border-white/15 rounded-3xl p-6 w-full max-w-md shadow-2xl space-y-5"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="text-lg font-bold text-white">
                {folderModal.mode === 'create' ? 'Nueva Carpeta Musical' : 'Editar Carpeta'}
              </h3>
              <button
                type="button"
                onClick={() => setFolderModal(null)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-gray-400 mb-1.5">
                Nombre
              </label>
              <input
                type="text"
                autoFocus
                required
                maxLength={45}
                value={folderModal.name}
                onChange={(e) => {
                  setFolderError('');
                  setFolderModal(prev => ({ ...prev, name: e.target.value }));
                }}
                placeholder="Ej: Nuestras Favoritas, Audios de Voz..."
                className="w-full bg-black/70 border border-white/15 focus:border-[#1DB954] rounded-xl px-4 py-3 text-sm text-white outline-none"
              />
              {folderError && (
                <p className="text-xs text-red-400 mt-1.5 font-medium">{folderError}</p>
              )}
              {folderModal.mode === 'create' && (
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {FOLDER_SUGGESTIONS.map((sug) => (
                    <button
                      key={sug}
                      type="button"
                      onClick={() => setFolderModal(prev => ({ ...prev, name: sug }))}
                      className="px-2.5 py-1 rounded-full bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-[11px] text-gray-300 cursor-pointer"
                    >
                      {sug}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-gray-400 mb-1.5">
                Descripción (opcional)
              </label>
              <input
                type="text"
                maxLength={100}
                value={folderModal.description}
                onChange={(e) => setFolderModal(prev => ({ ...prev, description: e.target.value }))}
                placeholder="Ej: Audios especiales para escuchar juntos"
                className="w-full bg-black/70 border border-white/15 focus:border-[#1DB954] rounded-xl px-4 py-3 text-sm text-white outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-gray-400 mb-2">
                Color
              </label>
              <div className="flex items-center gap-2.5">
                {CUSTOM_THEME_KEYS.map((key) => {
                  const t = FOLDER_THEMES[key];
                  const active = folderModal.color === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setFolderModal(prev => ({ ...prev, color: key }))}
                      className={`w-10 h-10 rounded-xl bg-gradient-to-br ${t.cover} transition-all cursor-pointer flex items-center justify-center ${
                        active ? 'ring-2 ring-white scale-110 shadow-lg' : 'opacity-65 hover:opacity-100'
                      }`}
                      title={t.label}
                    >
                      {active && (
                        <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                        </svg>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setFolderModal(null)}
                className="flex-1 py-3 rounded-xl bg-white/5 hover:bg-white/10 text-gray-300 font-bold text-xs uppercase tracking-wider transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSavingFolder}
                className={`flex-1 py-3 rounded-xl font-extrabold text-xs uppercase tracking-wider transition-colors shadow-[0_0_20px_rgba(29,185,84,0.3)] ${
                  isSavingFolder
                    ? 'bg-emerald-700 text-black/70 cursor-not-allowed'
                    : 'bg-[#1DB954] hover:bg-[#1ed760] text-black cursor-pointer'
                }`}
              >
                {isSavingFolder ? 'Guardando...' : (folderModal.mode === 'create' ? 'Crear Carpeta' : 'Guardar')}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
