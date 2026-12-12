//testing

import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import {
  ArrowLeft,
  Captions,
  Check,
  CheckCircle,
  Disc,
  Lock,
  Maximize2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Moon,
  Bed,
} from 'lucide-react';
import PatientSidebarShell from './patient/PatientSidebarShell';
import {
  sleepModuleWeekOrder,
  sleepModuleData,
  toSleepWeekKeyFromSlug,
  sleepWeekNumberFromKey,
  weekSlugFromKey,
  type SleepModuleWeekKey,
} from '../data/sleepModuleData';
import { modulesAPI, type ModuleWithProgress } from '../utils/modulesAPI';
import { supabase } from '../utils/supabaseClient';
import { useAuth } from '../contexts/useAuth'; 

interface PlayerSelection {
  id: string;
  title: string;
  description: string;
  duration: string;
  videoUrl: string;
  captionUrl?: string;
  kind: 'queue' | 'resource';
}

type ModuleSummaries = {
  week: number;
  contents: React.ReactNode;

};



type ResourceLink = {
  label: string;
  url: string;
};

type StaticResource = {
  id: string;
  title: string;
  description?: string;
  icon: React.ComponentType<{ size?: number; color?: string }>;
  downloadUrl?: string,
  fileName?: string,
  path?: string;
  links?: ResourceLink[];
};

const staticResources: StaticResource[] = [
  {
    id: 'act_interfere_sleep',
    title: 'Activities that Interfere with Sleep',
    icon: Bed,
    //downloadUrl: '../../../public/assets/Activities-that-Interfere-with-Sleep.pdf',
    downloadUrl: 'https://preserve-mci-main-one.vercel.app/assets/Activities-that-Interfere-with-Sleep.pdf'
  },
  {
    id: 'sleep_hygiene',
    title: 'Sleep Hygiene',
    icon: Moon,
    downloadUrl: 'https://preserve-mci-main-one.vercel.app/assets/Sleep-Hygiene.pdf',
  },
  {
    id: 'stim_control_instr',
    title: 'Stimulus Control Instructions',
    icon: Bed,
    downloadUrl: 'https://preserve-mci-main-one.vercel.app/assets/Stimulus-Control-Instructions.pdf',
  },

];





export default function SleepModulePage() {
  const navigate = useNavigate();
  const { moduleId } = useParams();

  const weekKey = useMemo(() => {
    if (!moduleId) return null;
    return toSleepWeekKeyFromSlug(moduleId);
  }, [moduleId]);

  const role = localStorage.getItem('role'); 
  const modulesPath = role === "patient" ? "/sleep-modules" : "/caregiver/sleep-modules";

  const [module, setModule] = useState<ModuleWithProgress | null>(null);
  const [activeQueueIndex, setActiveQueueIndex] = useState(0);
  const [activeTab, setActiveTab] = useState<'queue' | 'resources'>('queue');
  const [selectedResource, setSelectedResource] = useState<PlayerSelection | null>(null);
  const [countdownSeconds, setCountdownSeconds] = useState<number | null>(null);
  const [pendingNextIndex, setPendingNextIndex] = useState<number | null>(null);
  const [showCompletionModal, setShowCompletionModal] = useState(false);
  const [isPlaceholderSimulating, setIsPlaceholderSimulating] = useState(false);
  const [mockElapsedMs, setMockElapsedMs] = useState(0);
  const [mockSpeed, setMockSpeed] = useState(1);
  const [isRealPlaying, setIsRealPlaying] = useState(false);
  const [captionsEnabled, setCaptionsEnabled] = useState(false);
  const [captionStatus, setCaptionStatus] = useState<'ready' | 'unavailable'>('unavailable');

  const countdownTimerRef = useRef<number | null>(null);
  const placeholderTimerRef = useRef<number | null>(null);
  const playerRef = useRef<HTMLVideoElement | null>(null);
  const youtubePlayerRef = useRef<HTMLIFrameElement | null>(null);
  const ytPlayerRef = useRef<any>(null);
  const fullscreenContainerRef = useRef<HTMLDivElement | null>(null);
  const playerContainerRef = useRef<HTMLDivElement | null>(null);
  const shouldAutoplayNextRef = useRef(false);
  const placeholderEndedRef = useRef(false);
  const mockElapsedMsRef = useRef(0);
  const [nextModuleData, setNextModuleData] = useState<any>(null);

  const [people, setPeople] = useState<'All' | 'Some' | 'None' | ''>('');
  const [expandedResourceIds, setExpandedResourceIds] = useState<Record<string, boolean>>({});
  const { resourceId } = useParams();

  const toggleResourceLinks = (resourceId: string) => {
    setExpandedResourceIds((prev) => ({
      ...prev,
      [resourceId]: !prev[resourceId],
    }));
  };



  


  function isYouTubeUrl(url: string) {
  return url.includes('youtube.com') || url.includes('youtu.be');
}


  
  useEffect(() => {
    if (!moduleId) {
      navigate('/modules', { replace: true });
      return;
    }

    if (!toSleepWeekKeyFromSlug(moduleId)) {
      navigate('/modules', { replace: true });
    }
  }, [moduleId, navigate]);

  useEffect(() => {
    if (!weekKey) return;
    let mounted = true;

    setShowCompletionModal(false);
    setSelectedResource(null);
    setActiveTab('queue');
    stopCountdown();

    async function load() {
      try {
        const response = await modulesAPI.getModuleWeek(weekKey);
        if (!mounted) return;

        if (!response.module.unlocked) {
          navigate('/modules');
          return;
        }

        setModule(response.module);
        const firstUnwatchedIndex = response.module.queue.findIndex((item) => !item.progress.watched);
        setActiveQueueIndex(firstUnwatchedIndex >= 0 ? firstUnwatchedIndex : Math.max(response.module.queue.length - 1, 0));
      } catch {
        if (mounted) navigate('/modules');
      }
    }

    void load();

    return () => {
      mounted = false;
    };
  }, [navigate, weekKey]);

  const { user } = useAuth();
  const [prescribedSleepHours, setPrescribedSleepHours] = useState<number | null>(null);

  useEffect(() => {
    if (!user) return;
    supabase
      .from('clinician_patients')
      .select('prescribed_sleep_hours')
      .eq('patient_id', user.id)
      .eq('status', 'active')
      .order('assigned_at', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => {
        if (data?.prescribed_sleep_hours != null) {
          setPrescribedSleepHours(Number(data.prescribed_sleep_hours));
        }
      });
  }, [user]);

  useEffect(() => {
    return () => {
      if (countdownTimerRef.current) {
        window.clearInterval(countdownTimerRef.current);
      }
      if (placeholderTimerRef.current) {
        window.clearTimeout(placeholderTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    // Reset playback UI for each newly selected video
    mockElapsedMsRef.current = 0;
    setMockElapsedMs(0);
    setIsPlaceholderSimulating(false);
    setIsRealPlaying(false);
    placeholderEndedRef.current = false;
    setCaptionsEnabled(false);
    setCaptionStatus('unavailable');
  }, [activeQueueIndex, selectedResource?.id]);

  const currentQueueVideo = module?.queue
  [activeQueueIndex] ?? null;
  const currentSelection: PlayerSelection | null = selectedResource ?? (currentQueueVideo
    ? {
        id: currentQueueVideo.id,
        title: currentQueueVideo.title,
        description: currentQueueVideo.description,
        duration: currentQueueVideo.duration,
        videoUrl: currentQueueVideo.videoUrl,
        kind: 'queue',
        captionUrl: currentQueueVideo.captionUrl,
      }
    : null);
    

  useEffect(() => {
    const player = playerRef.current;
    if (!player || !currentSelection?.videoUrl) {
      setCaptionStatus('unavailable');
      return;
    }

    const tracks = Array.from(player.textTracks || []);
    if (tracks.length === 0) {
      setCaptionStatus('unavailable');
      return;
    }

    setCaptionStatus('ready');
    tracks.forEach((track) => {
      track.mode = captionsEnabled ? 'showing' : 'hidden';
    });
  }, [captionsEnabled, currentSelection?.id, currentSelection?.videoUrl]);

  const nextQueueVideo = module && pendingNextIndex !== null ? module.queue[pendingNextIndex] : null;
  


  useEffect(() => {
    if (!currentSelection || currentSelection.kind !== 'queue') return;

    if (isYouTubeUrl(currentSelection.videoUrl)) {
      const initYTPlayer = () => {
      if (!youtubePlayerRef.current) return;
      new (window as any).YT.Player(youtubePlayerRef.current, {
        events: {
          onReady: (event: any) => {
            ytPlayerRef.current = event.target;
            // auto-advance-to-next-video playback is triggered from here
            if (shouldAutoplayNextRef.current) {
              shouldAutoplayNextRef.current = false;
              event.target.playVideo();
            }
          },
          onStateChange: (event: any) => {
            if (event.data === 0) {
              setIsRealPlaying(false);
              void handleQueueVideoEnded();
            } else if (event.data === 1) {
              setIsRealPlaying(true);
            } else if (event.data === 2) {
              setIsRealPlaying(false);
            }
          },
        },
      });
    };

    if (!(window as any).YT) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      document.body.appendChild(tag);
      (window as any).onYouTubeIframeAPIReady = initYTPlayer;
    } else if ((window as any).YT?.Player) {
      initYTPlayer();
    } else {
      (window as any).onYouTubeIframeAPIReady = initYTPlayer;
    }
    }
    
})

  async function refreshWeek(keepQueueIndex = true) {
    if (!weekKey) return;
    try {
      const response = await modulesAPI.getModuleWeek(weekKey);
      setModule(response.module);
      if (!keepQueueIndex) {
        const firstUnwatchedIndex = response.module.queue.findIndex((item) => !item.progress.watched);
        setActiveQueueIndex(firstUnwatchedIndex >= 0 ? firstUnwatchedIndex : Math.max(response.module.queue.length - 1, 0));
      }
    } catch {
      // Silently ignore — module state unchanged.
    }
  }

  async function markCurrentQueueVideo(watchedPercent: number) {
    if (!module || !currentQueueVideo) return;
    try {
      await modulesAPI.postVideoProgress(module.weekKey, currentQueueVideo.id, { watchedPercent });
      await refreshWeek(true);
    } catch {
      // Silently ignore — progress will sync on next load.
    }
  }

  function stopCountdown() {
    if (countdownTimerRef.current) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    setCountdownSeconds(null);
    setPendingNextIndex(null);
  }

  function stopPlaceholderSimulation() {
    if (placeholderTimerRef.current) {
      window.clearInterval(placeholderTimerRef.current);
      placeholderTimerRef.current = null;
    }
    setIsPlaceholderSimulating(false);
  }

  function playPlaceholder() {
    if (mockElapsedMs >= 3000) {
      mockElapsedMsRef.current = 0;
      setMockElapsedMs(0);
      placeholderEndedRef.current = false;
    }
    setIsPlaceholderSimulating(true);
  }

  function startCountdownForNext(nextIndex: number | null) {
    if (!module || nextIndex === null) {
      setShowCompletionModal(true);
      return;
    }

    stopCountdown();
    setPendingNextIndex(nextIndex);
    setCountdownSeconds(3);

    countdownTimerRef.current = window.setInterval(() => {
      setCountdownSeconds((previous) => {
        if (previous === null) return null;
        if (previous <= 1) {
          if (countdownTimerRef.current) {
            window.clearInterval(countdownTimerRef.current);
            countdownTimerRef.current = null;
          }
          shouldAutoplayNextRef.current = true;
          setActiveQueueIndex(nextIndex);
          setSelectedResource(null);
          setPendingNextIndex(null);
          return null;
        }
        return previous - 1;
      });
    }, 1000);
  }

  async function handleQueueVideoEnded() {
    console.log('handleQueueVideoEnded - activeQueueIndex:', activeQueueIndex, 'module.queue.length:', module?.queue.length);
    if (!module || !currentQueueVideo) return;

    await markCurrentQueueVideo(100);
    stopPlaceholderSimulation();

    const lastIndex = module.queue.length - 1;
    const isLast = activeQueueIndex >= lastIndex;

    

    if (isLast) {
      setPostVideoQuestion(true);
      setShowCompletionModal(true);
      return;
    }
    setPeople('');
    setPostVideoQuestion(true);
    //startCountdownForNext(activeQueueIndex + 1);
  }

  function queueStatus(index: number): 'Playing' | 'Up next' | 'Completed' | 'Locked' {
    if (!module) return 'Locked';

    const item = module.queue[index];
    if (item.progress.watched) return 'Completed';
    
    if (index === activeQueueIndex && !selectedResource) return 'Playing';

    // Find the first unwatched video
    const firstUnwatched = module.queue.findIndex((v) => !v.progress.watched);
    if (index === firstUnwatched) return 'Up next';

    return 'Locked';
  }

  function stepStyle(status: ReturnType<typeof queueStatus>) {
    if (status === 'Playing') {
      return { borderLeft: '2px solid #7200CA', backgroundColor: '#F9F7FF' };
    }

    return { borderLeft: '2px solid transparent', backgroundColor: 'white' };
  }

  const nextWeekKey = useMemo(() => {
    if (!module) return null;
    const index = sleepModuleWeekOrder.indexOf(module.weekKey);
    if (index < 0 || index === sleepModuleWeekOrder.length - 1) return null;
    return sleepModuleWeekOrder[index + 1];
  }, [module]);

  useEffect(() => {
    if (!module || selectedResource) return;
    if (!shouldAutoplayNextRef.current) return;

    const queueVideo = module.queue[activeQueueIndex];
    if (!queueVideo) return;

    //autoplay
    if (!queueVideo.videoUrl) {
      shouldAutoplayNextRef.current = false;
      playPlaceholder();
    }
  }, [activeQueueIndex, module, selectedResource]);

  //After video question
  const [postVideoQuestion, setPostVideoQuestion] = useState<boolean>(false);

  

  interface VideoWatchLog {
    userId: string;
    videoId: string;
    watchedWithSomeone: 'All' | 'Some' | 'None';
    watchedAt: Date;
  }

  const currentUserId = user?.id;
  const currentVideo = currentSelection;



  async function logVideoWatch(
    userId: string,
    videoId: string,
    people: 'All' | 'Some' | 'None'
  ) {

    const {data, error} = await supabase
      .from('video_watch_logs')
      .insert({
        user_id: userId,
        video_id: videoId,
        watched_with_someone: people,
        watched_at: new Date().toISOString()
      });
    
      if (error) {
        console.error("Error saving video watch:", error);
        return;
      }
  }

  async function handleCloseQuestion() {
    if (!people) {
      alert('Please select All, Some, or None.');
      return;
    }

    if (!currentUserId || !currentQueueVideo) {
      console.error("Missing user or video ID");
      return;
    }

    await logVideoWatch(
      currentUserId,
      currentQueueVideo.id,
      people
    );

    setPostVideoQuestion(false);



    startCountdownForNext(activeQueueIndex + 1);
}

  


  const [isOpen, setIsOpen] = useState<boolean>(false);
  const handleOpen = () => setIsOpen(true);
  const handleClose = () => setIsOpen(false);

  const moduleSummaries: ModuleSummaries[] = [
  {
    week: 1,
    contents: (
      <>
        <h2
          className="items-center justify-center"
          style={{
            padding: '10px',
            color: '#7200CA',
            textAlign: 'center',
            fontSize: '28px'
          }}
        >
          <strong>Module 1 Summary: Sleep and Your Brain</strong>
        </h2>

        <div style={{fontSize: '22px'}}>

        <p style={{ fontSize: '22px' }}>
          <strong style={{ color: '#7200CA' }}>What you learned this week</strong>
          <ul style={{ listStyleType: 'disc', marginLeft: '5%' }}>
            <li>Good sleep helps your brain clear waste, store memories, and handle stress.</li>
            <li>Your bed should be a cue for sleep. The more time you spend awake in bed, the harder it becomes to fall asleep.</li>
            <li>A few daily habits make sleep easier: the same wake time every day, daylight in the morning, and less caffeine after lunch.</li>
          </ul>
        </p>

        <p>
          <strong style={{ color: '#7200CA' }}>Your wake time this week:</strong> up at [wake time] every day. Your sleep window starts in Week 2, after your clinician reviews this week’s sleep diary.
        </p>

        <p>
          <strong style={{ color: '#7200CA' }}>Your plan for this week</strong>
          <ul style={{ listStyleType: 'disc', marginLeft: '5%' }}>
            <li>Get up at the same time every day, even on weekends: [wake time].</li>
            <li>Go to bed only when you feel sleepy, not just tired.</li>
            <li>If you can’t sleep and feel awake or frustrated, get up and do something quiet in dim light. Go back to bed when you feel sleepy.</li>
          </ul>
        </p>

        <p>
          <strong style={{ color: '#7200CA' }}>Write it in your calendar:</strong> your wake time and your next check-in. Tick off each day you follow the plan.
        </p>

        <p>
          <strong style={{ color: '#7200CA' }}>Talk with your care partner:</strong> what could make it hard to get out of bed when you can’t sleep? How can your partner help?
        </p>

        <p>
          <strong style={{ color: '#7200CA' }}>Bring to your check-in:</strong> one night that went well, and one that didn’t.
        </p>

        <p>
          <strong style={{ color: '#7200CA' }}>Good to know:</strong> If you get up at night, use a night-light and stand up slowly. Don’t drive or use machinery if you feel very sleepy.
        </p>

        <p>
          <strong style={{ color: '#7200CA' }}>Need help?</strong> Message the study team on the platform. For a mental health crisis, call or text 988.
        </p>
        </div>

        <div className="flex items-center justify-between mt-4">
          <button
            className="rounded-lg px-4 py-2 cursor-pointer flex justify-start"
            style={{
              backgroundColor: '#7200CA',
              color: 'white',
              fontSize: '14px',
              fontWeight: 600,
              marginTop: '3%'
            }}
            onClick={handleClose}
          >
            Close
          </button>

          <a
            className="rounded-lg px-4 py-2 cursor-pointer flex justify-end"
            style={{
              backgroundColor: '#7200CA',
              color: 'white',
              fontSize: '14px',
              fontWeight: 600,
              marginTop: '3%'
            }}

            href='https://preserve-mci-main-one.vercel.app/assets/Sleep1-Summary.pdf'
            download
            target="_blank"
            rel="noopener noreferrer"
          >
            Download
          </a>
        </div>
      </>
    )
  },

  {
    week: 2,
    contents: (
      <>
        <h2
          className="items-center justify-center"
          style={{
            padding: '10px',
            color: '#7200CA',
            textAlign: 'center',
            fontSize: '28px'
          }}
        >
          <strong>Module 2 Summary: Your Sleep Window</strong>
        </h2>
        <div style={{ fontSize: '22px' }}>

          <div style={{fontSize: '22px'}}>

        <p >
          <strong style={{ color: '#7200CA' }}>What you learned this week</strong>
          <ul style={{ listStyleType: 'disc', marginLeft: '5%' }}>
            <li>Spending less time awake in bed helps your sleep become deeper and more solid.</li>
            <li>Your sleep window is the time you will be in bed each night. It is set from your sleep diary and changes a little each week.</li>
            <li>Setting aside “worry time” earlier in the evening, and using a relaxation skill at bedtime, can help quiet your mind.</li>
          </ul>
        </p>

        <p>
          <strong style={{ color: '#7200CA' }}>Your sleep window this week:</strong> in bed at [bedtime], up at [wake time].
        </p>

        <p>
          <strong style={{ color: '#7200CA' }}>Your plan for this week</strong>
          <ul style={{ listStyleType: 'disc', marginLeft: '5%' }}>
            <li>Stay up until your bedtime, and get up at your wake time every day.</li>
            <li>Take 15 minutes of worry time before dinner. Write your worries down, with one next step for each.</li>
            <li>Practice your relaxation skill once a day: [slow breathing or muscle relaxation].</li>
          </ul>
        </p>

        <p>
          <strong style={{ color: '#7200CA' }}>Write it in your calendar:</strong> your bedtime and wake time, worry time, and your next check-in. Tick off each day you follow the plan.
        </p>

        <p>
          <strong style={{ color: '#7200CA' }}>Talk with your care partner:</strong> what can you do in the evening to stay awake until your bedtime?
        </p>

        <p>
          <strong style={{ color: '#7200CA' }}>Bring to your check-in:</strong> how you felt during the day, and any times you felt very sleepy.
        </p>

        <p>
          <strong style={{ color: '#7200CA' }}>Good to know:</strong> If you get up at night, use a night-light and stand up slowly. Don’t drive or use machinery if you feel very sleepy.
        </p>

        <p>
          <strong style={{ color: '#7200CA' }}>Need help?</strong> Message the study team on the platform. For a mental health crisis, call or text 988.
        </p>
        </div>

        </div>

        <div className="flex items-center justify-between mt-4">
          <button
            className="rounded-lg px-4 py-2 cursor-pointer flex justify-start"
            style={{
              backgroundColor: '#7200CA',
              color: 'white',
              fontSize: '14px',
              fontWeight: 600,
              marginTop: '3%'
            }}
            onClick={handleClose}
          >
            Close
          </button>

          <a
            className="rounded-lg px-4 py-2 cursor-pointer flex justify-end"
            style={{
              backgroundColor: '#7200CA',
              color: 'white',
              fontSize: '14px',
              fontWeight: 600,
              marginTop: '3%'
            }}
            href='https://preserve-mci-main-one.vercel.app/assets/Sleep2-Summary.pdf'
            download
            target="_blank"
            rel="noopener noreferrer"
          >
            Download
          </a>
        </div>
      </>
    )
  },

  {
    week: 3,
    contents: (
      <>
        <h2
          className="items-center justify-center"
          style={{
            padding: '10px',
            color: '#7200CA',
            textAlign: 'center',
            fontSize: '28px'
          }}
        >
          <strong>Module 3 Summary: Sleep, Memory, and Your Thoughts </strong>
        </h2>

        <div style={{fontSize: '22px'}}>

        <p style={{ fontSize: '22px' }}>
          <strong style={{ color: '#7200CA' }}>What you learned this week</strong>
          <ul style={{ listStyleType: 'disc', marginLeft: '5%' }}>
            <li>Poor sleep can make memory problems feel worse. Better sleep can help you think more clearly during the day. </li>
            <li>Thoughts like “I’ll never sleep tonight” can keep you awake. Noticing and changing them can help. </li>
            <li>Managing daytime stress, with breaks, a routine, and time with others, helps you sleep at night.  </li>
          </ul>
        </p>

        <p>
          <strong style={{ color: '#7200CA' }}>Your sleep window this week:</strong>  in bed at [bedtime], up at [wake time].  
        </p>

        <p>
          <strong style={{ color: '#7200CA' }}>Your plan for this week</strong>
          <ul style={{ listStyleType: 'disc', marginLeft: '5%' }}>
            <li>Keep your sleep window </li>
            <li>When a worrying sleep thought comes up, try “catch it, check it, change it.” Notice the thought, ask whether it’s true, and replace it with a calmer one.  </li>
            <li>Plan one relaxing or enjoyable activity each day. </li>
          </ul>
        </p>

        <p>
          <strong style={{ color: '#7200CA' }}>Write it in your calendar:</strong> your bedtime and wake time, your daily activity, and your next check-in. Tick off each day you follow the plan.  
        </p>

        <p>
          <strong style={{ color: '#7200CA' }}>Talk with your care partner:</strong> which thoughts about sleep come up most for you? What is a calmer way to see them? 
        </p>

        <p>
          <strong style={{ color: '#7200CA' }}>Bring to your check-in:</strong> one thought you caught and changed this week. 
        </p>

        <p>
          <strong style={{ color: '#7200CA' }}>Good to know:</strong> Some nights will still be hard, and that’s normal. One bad night does not undo your progress. Keep your wake time the same. 
          </p>

        <p>
          <strong style={{ color: '#7200CA' }}>Need help?</strong> Message the study team on the platform. For a mental health crisis, call or text 988.
        </p>

        </div>

        <div className="flex items-center justify-between mt-4">
          <button
            className="rounded-lg px-4 py-2 cursor-pointer flex justify-start"
            style={{
              backgroundColor: '#7200CA',
              color: 'white',
              fontSize: '14px',
              fontWeight: 600,
              marginTop: '3%'
            }}
            onClick={handleClose}
          >
            Close
          </button>

          <a
            className="rounded-lg px-4 py-2 cursor-pointer flex justify-end"
            style={{
              backgroundColor: '#7200CA',
              color: 'white',
              fontSize: '14px',
              fontWeight: 600,
              marginTop: '3%'
            }}
            href='https://preserve-mci-main-one.vercel.app/assets/Sleep3-Summary.pdf'
            download
            target="_blank"
            rel="noopener noreferrer"
          >
            Download
          </a>
        </div>
      </>
    )
  },

  {
    week: 4,
    contents: (
      <>
        <h2
          className="items-center justify-center"
          style={{
            padding: '10px',
            color: '#7200CA',
            textAlign: 'center',
            fontSize: '28px'
          }}
        >
          <strong>Module 4 Summary: Keeping Your Progress </strong>
        </h2>

        <div style={{fontSize: '22px'}}>

        <p style={{ fontSize: '22px' }}>
          <strong style={{ color: '#7200CA' }}>What you learned this week</strong>
          <ul style={{ listStyleType: 'disc', marginLeft: '5%' }}>
            <li>The skills that improved your sleep work best when you keep using them. </li>
            <li>Stress, illness, or travel can bring sleep problems back. You now know what to do if that happens. </li>
            <li>See your doctor if you have loud snoring, gasping at night, leg discomfort, or poor sleep that lasts more than a few weeks.  </li>
          </ul>
        </p>

        <p>
          <strong style={{ color: '#7200CA' }}>Your sleep window from now on: </strong> in bed at [bedtime], up at [wake time].  
        </p>

        <p>
          <strong style={{ color: '#7200CA' }}>Your plan for this week</strong>
          <ul style={{ listStyleType: 'disc', marginLeft: '5%' }}>
            <li>Finish My Sleep Plan with your care partner, then print it or save it.</li>
            <li>Keep your wake time the same every day.</li>
            <li>If sleep gets worse for more than a few nights, go back to the steps in My Sleep Plan. </li>
          </ul>
        </p>

        <p>
          <strong style={{ color: '#7200CA' }}>Write it in your calendar:</strong> your bedtime and wake time, a monthly reminder to read My Sleep Plan, and when your booster session will be.  
        </p>

        <p>
          <strong style={{ color: '#7200CA' }}>Talk with your care partner:</strong> What helped your sleep most? How will you notice if old habits come back? 
        </p>

        <p>
          <strong style={{ color: '#7200CA' }}>Bring to your check-in:</strong> Your completed My Sleep Plan. 
        </p>

        <p>
          <strong style={{ color: '#7200CA' }}>Good to know:</strong> You can rewatch any session and print any handout in your session library at any time. 
        </p>

        <p>
          <strong style={{ color: '#7200CA' }}>Need help?</strong> Message the study team on the platform. For a mental health crisis, call or text 988.
        </p>

        </div>

        <div className="flex items-center justify-between mt-4">
          <button
            className="rounded-lg px-4 py-2 cursor-pointer flex justify-start"
            style={{
              backgroundColor: '#7200CA',
              color: 'white',
              fontSize: '14px',
              fontWeight: 600,
              marginTop: '3%'
            }}
            onClick={handleClose}
          >
            Close
          </button>

          <a
            className="rounded-lg px-4 py-2 cursor-pointer flex justify-end"
            style={{
              backgroundColor: '#7200CA',
              color: 'white',
              fontSize: '14px',
              fontWeight: 600,
              marginTop: '3%'
            }}
            href='https://preserve-mci-main-one.vercel.app/assets/Sleep4-Summary.pdf'
            download
            target="_blank"
            rel="noopener noreferrer"
          >
            Download
          </a>
        </div>
      </>
    )
  }

];



  if (!weekKey || !module || !currentSelection) {
    return (
      <PatientSidebarShell>
        <div className="min-h-screen px-6 py-8 lg:px-10" style={{ backgroundColor: '#F9FAFB' }}>
          <div className="mx-auto max-w-5xl rounded-xl bg-white p-8 text-center" style={{ border: '0.5px solid #E9D5FF' }}>
            <h1 style={{ color: '#1A1A2E', fontSize: '20px', fontWeight: 700 }}>Loading module...</h1>
          </div>
        </div>
      </PatientSidebarShell>
    );
  }

  const isQueueSelection = currentSelection.kind === 'queue';
  const queueHasPrevious = isQueueSelection && activeQueueIndex > 0;
  const queueHasNext = isQueueSelection && activeQueueIndex < module.queue.length - 1;
  // Next video is only allowed once everything through the current one has been watched
  const nextQueueUnlocked =
    queueHasNext && module.queue.slice(0, activeQueueIndex + 1).every((v) => v.progress.watched);
  const isPlaceholderMode = !currentSelection.videoUrl;
  const isPlaying = isPlaceholderMode ? isPlaceholderSimulating : isRealPlaying;

  function goToPrevious() {
    if (!queueHasPrevious) return;
    stopPlaceholderSimulation();
    stopCountdown();
    setSelectedResource(null);
    setActiveQueueIndex((previous) => Math.max(0, previous - 1));
  }

  function goToNext() {
    if (!nextQueueUnlocked) return;
    stopPlaceholderSimulation();
    stopCountdown();
    setSelectedResource(null);
    setActiveQueueIndex((previous) => Math.min(module.queue.length - 1, previous + 1));
  }

  function togglePlayback() {
    if (!isQueueSelection) return;

    if (isPlaceholderMode) {
      setIsPlaceholderSimulating((previous) => !previous);
      return;
    }

    const player = playerRef.current;
    if (!player) return;

    if (isRealPlaying) {
      player.pause();
    } else {
      void player.play();
    }
  }

  function requestFullSize() {
    const target = fullscreenContainerRef.current ?? playerContainerRef.current;
    if (!target) return;

    if (document.fullscreenElement) {
      void document.exitFullscreen();
      return;
    }

    void target.requestFullscreen?.();
  }


  return (
    <PatientSidebarShell>
      <div className="min-h-screen px-6 py-8 lg:px-10" style={{ backgroundColor: '#F9FAFB' }}>
        <div className="mx-auto max-w-6xl">
          <header className="mb-6 flex items-center justify-between">
            <button
              onClick={() => navigate(modulesPath, { replace: true })}
              className="inline-flex items-center gap-1.5 hover:opacity-90 cursor-pointer"
              style={{ color: '#7200CA', fontSize: '16px', fontWeight: 500 }}
            >
              <ArrowLeft size={16} />
              <span>Back to Modules</span>
            </button>
            <h1 style={{ fontSize: '22px', fontWeight: 700, color: '#1A1A2E' }}>Weekly Sleep Modules</h1>
          </header>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,70%)_minmax(0,30%)]">
            <section>
              <div ref={fullscreenContainerRef}>
                <div
                  ref={playerContainerRef}
                  className="relative overflow-hidden rounded-[12px]"
                  style={{ backgroundColor: '#1A1A2E', aspectRatio: '16 / 9' }}
                >
                  <button
                    onClick={() => setCaptionsEnabled((previous) => !previous)}
                    className="absolute right-3 top-3 z-20 rounded px-2 py-1 inline-flex items-center gap-1"
                    style={{
                      color: captionsEnabled ? '#FFFFFF' : '#E5E7EB',
                      border: captionsEnabled ? '1px solid #FFFFFF' : '1px solid #9CA3AF',
                      backgroundColor: 'rgba(26, 26, 46, 0.55)',
                      fontSize: '12px',
                      fontWeight: 500,
                    }}
                    title={
                      captionStatus === 'ready'
                        ? 'Toggle captions'
                        : 'Captions unavailable for this video'
                    }
                  >
                    <Captions size={14} />
                    <span>CC</span>
                  </button>

                  {currentSelection.videoUrl ? (
                    currentSelection.videoUrl.includes('youtube.com') ||
                    currentSelection.videoUrl.includes('youtu.be') ? (
                      <iframe
                        ref={youtubePlayerRef}
                        className="h-full w-full"
                        src={currentSelection.videoUrl}
                        title={currentSelection.title}
                        allow="autoplay; encrypted-media; picture-in-picture"
                        allowFullScreen
                      />
                    ) : (
                      <video
                        ref={playerRef}
                        className="h-full w-full"
                        controls
                        autoPlay
                        src={currentSelection.videoUrl}
                        onPlay={() => setIsRealPlaying(true)}
                        onPause={() => setIsRealPlaying(false)}
                        onLoadedMetadata={() => {
                          const player = playerRef.current;
                          if (!player) return;

                          const hasTracks = Array.from(player.textTracks || []).length > 0;
                          setCaptionStatus(hasTracks ? 'ready' : 'unavailable');

                          player.playbackRate = mockSpeed;
                        }}
                        onEnded={() => {
                          setIsRealPlaying(false);
                          

                          if (currentSelection.kind === 'queue') {
                            void handleQueueVideoEnded();
                          }
                        }}
                      >
                        {currentSelection.captionUrl && (
                          <track
                            kind="captions"
                            src={currentSelection.captionUrl}
                            srcLang="en"
                            label="English"
                          />
                        )}
                      </video>
                    )
                  ) : (
                    <button
                      onClick={() => {
                        if (currentSelection.kind === 'queue') {
                          playPlaceholder();
                        }
                      }}
                      className="h-full w-full"
                      style={{ backgroundColor: '#1A1A2E' }}
                    >
                      <div className="flex h-full items-center justify-center">
                        <Play size={48} color="white" fill="white" opacity={0.6} />
                      </div>
                    </button>
                  )}



                  {countdownSeconds !== null && nextQueueVideo && (
                    <div
                      className="absolute inset-0 flex flex-col items-center justify-center"
                      style={{ backgroundColor: 'rgba(26,26,46,0.85)', borderRadius: '12px' }}
                    >
                      <p style={{ fontSize: '16px', color: 'white', fontWeight: 500 }}>
                        Next up: {nextQueueVideo.title}
                      </p>
                      <p style={{ fontSize: '48px', color: '#C4B5FD', fontWeight: 700, lineHeight: 1.1 }}>
                        {countdownSeconds}
                      </p>
                      <button
                        onClick={() => {
                          if (pendingNextIndex !== null) {
                            stopCountdown();
                            shouldAutoplayNextRef.current = true;
                            setActiveQueueIndex(pendingNextIndex);
                            setSelectedResource(null);
                          }
                        }}
                        className="rounded-lg px-4 py-2"
                        style={{
                          background: 'linear-gradient(90deg, #6D28D9 0%, #5B21B6 100%)',
                          color: 'white',
                          fontSize: '13px',
                          fontWeight: 600,
                        }}
                      >
                        Play now
                      </button>
                      <button
                        onClick={() => {
                          stopCountdown();
                          stopPlaceholderSimulation();
                        }}
                        className="mt-2"
                        style={{ color: 'white', fontSize: '13px', textDecoration: 'underline' }}
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>

                {isQueueSelection && (
                  <div
                    className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[10px] bg-white px-3 py-2"
                    style={{ border: '0.5px solid #E9D5FF' }}
                  >
                    <div className="flex items-center gap-1">
                      <button
                        onClick={goToPrevious}
                        disabled={!queueHasPrevious}
                        className="rounded px-2 py-1 cursor-pointer disabled:cursor-not-allowed"
                        style={{ color: queueHasPrevious ? '#7200CA' : '#C4B5FD' }}
                      >
                        <SkipBack size={16} />
                      </button>
                      <button
                        onClick={togglePlayback}
                        className="rounded px-2 py-1 cursor-pointer"
                        style={{ color: '#7200CA' }}
                      >
                        {isPlaying ? <Pause size={16} /> : <Play size={16} fill="currentColor" />}
                      </button>
                      <button
                        onClick={goToNext}
                        disabled={!nextQueueUnlocked}
                        className="rounded px-2 py-1 cursor-pointer disabled:cursor-not-allowed"
                        style={{ color: nextQueueUnlocked ? '#7200CA' : '#C4B5FD' }}
                        title={!queueHasNext ? undefined : nextQueueUnlocked ? undefined : 'Finish the current video to unlock the next one'}
                      >
                        <SkipForward size={16} />
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <label style={{ fontSize: '12px', color: '#6B7280' }}>Speed</label>
                      <select
                        value={mockSpeed}
                        onChange={(event) => {
                          const speed = Number.parseFloat(event.target.value);
                          setMockSpeed(speed);
                          if (playerRef.current) { playerRef.current.playbackRate = speed; }
                        }}
                        className="rounded px-2 py-1 cursor-pointer"
                        style={{ border: '0.5px solid #C4B5FD', fontSize: '12px', color: '#1A1A2E' }}
                      >
                        <option value={0.5}>0.5x</option>
                        <option value={1}>1x</option>
                        <option value={1.25}>1.25x</option>
                        <option value={1.5}>1.5x</option>
                        <option value={2}>2x</option>
                      </select>
                      <button
                        onClick={requestFullSize}
                        className="rounded px-2 py-1 cursor-pointer"
                        style={{ color: '#7200CA' }}
                      >
                        <Maximize2 size={16} />
                      </button>
                    </div>
                  </div>
                )}

                {captionsEnabled && captionStatus === 'unavailable' && (
                  <p style={{ fontSize: '12px', color: '#9CA3AF', marginTop: '6px' }}>
                    Live captions are enabled, but this video does not include a caption track yet.
                  </p>
                )}
              </div>

              <h2 className="mt-4" style={{ fontSize: '18px', color: '#1A1A2E', fontWeight: 700 }}>
                {currentSelection.title}
              </h2>
              <p style={{ fontSize: '13px', color: '#9CA3AF' }}>
                Week {module.weekNumber} | {currentSelection.duration}
              </p>
              <p className="mt-2" style={{ fontSize: '14px', color: '#4B5563', lineHeight: 1.7 }}>
                {currentSelection.description}
              </p>

              <div className="mt-5 space-y-2 rounded-[12px] bg-white p-4" style={{ border: '0.5px solid #E9D5FF' }}>
                {module.queue.map((item, index) => {
                  const status = queueStatus(index);
                  const isCompleted = status === 'Completed';

                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between rounded-[10px] px-3 py-2"
                      style={stepStyle(status)}
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className="inline-flex h-6 w-6 items-center justify-center rounded-full"
                          style={
                            isCompleted
                              ? { backgroundColor: '#DCFCE7', color: '#166534' }
                              : { backgroundColor: '#F3E8FF', color: '#7200CA' }
                          }
                        >
                          {isCompleted ? <Check size={12} /> : <span style={{ fontSize: '12px', fontWeight: 600 }}>{index + 1}</span>}
                        </div>
                        <div>
                          <p style={{ fontSize: '14px', color: '#1A1A2E' }}>{item.title}</p>
                          <p style={{ fontSize: '12px', color: '#9CA3AF' }}>{item.duration}</p>
                        </div>
                      </div>
                      <span style={{ fontSize: '12px', color: '#9CA3AF' }}>{status}</span>
                    </div>
                  );
                })}
              </div>
            </section>

            <div className="flex flex-col gap-4 lg:sticky lg:top-8 self-start">
            <aside className="h-fit rounded-[12px] bg-white p-4" style={{ border: '0.5px solid #E9D5FF' }}>
              <div className="mb-3 flex gap-4">
                <button
                  onClick={() => setActiveTab('queue')}
                  style={
                    activeTab === 'queue'
                      ? { color: '#7200CA', borderBottom: '2px solid #7200CA', fontWeight: 600, fontSize: '14px' }
                      : { color: '#9CA3AF', fontSize: '13px' }
                  }
                  className="pb-1"
                >
                  Queue
                </button>
              </div>

              {activeTab === 'queue' && (
                <div className="space-y-2">
                  {module.queue.map((item, index) => {
                    const status = queueStatus(index);
                    const isCurrent = index === activeQueueIndex && !selectedResource;
                    const isCompleted = item.progress.watched;

                    return (
                      <button
                        key={item.id}
                        onClick={() => {
                          if (status === 'Locked') return;
                          // Block if any video before this one hasn't been watched
                          const allPreviousWatched = module.queue
                            .slice(0, index)
                            .every((v) => v.progress.watched);
                          if (!allPreviousWatched) return;
                          stopPlaceholderSimulation();
                          setActiveQueueIndex(index);
                          setSelectedResource(null);
                          stopCountdown();
                        }}
                        className="w-full rounded-[8px] px-2 py-2 text-left"
                        style={
                          isCurrent
                            ? { borderLeft: '2px solid #7200CA', backgroundColor: '#F9F7FF' }
                            : { opacity: isCompleted ? 0.5 : 1 }
                        }
                      >
                        <div className="flex items-center gap-2">
                          <div
                            className="relative flex h-[50px] w-[80px] items-center justify-center rounded-[6px]"
                            style={{ backgroundColor: '#1A1A2E' }}
                          >
                            <Play size={14} color="white" fill="white" opacity={0.7} />
                            {isCompleted && (
                              <div className="absolute -right-1 -top-1 rounded-full bg-[#DCFCE7] p-1">
                                <Check size={10} color="#166534" />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate" style={{ fontSize: '13px', color: '#1A1A2E', fontWeight: 500 }}>
                              {item.title}
                            </p>
                            <p style={{ fontSize: '11px', color: '#9CA3AF' }}>{item.duration}</p>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              
            </aside>
              <div className="rounded-[12px] bg-white p-4" style={{ backgroundColor: '#F3E9FB', border: '0.5px solid #E9D5FF' }}>
                <p style={{ fontSize: '16px', color: '#6B7280', marginBottom: '4px' }}>
                  Sleep Prescription
                </p>
                <p style={{ fontSize: '22px', fontWeight: 600, color: '#7200CA' }}>
                  {prescribedSleepHours != null ? `${prescribedSleepHours} hrs` : '—'}
                </p>
                <p style={{ fontSize: '14px', color: '#6B7280', marginTop: '2px' }}>
                  Recommended by your clinician
                </p>
              </div>

              <div className="rounded-[12px] bg-white p-4" style={{ backgroundColor: '#F3E9FB', border: '0.5px solid #E9D5FF' }}>
                <p style={{ fontSize: '16px', color: '#6B7280', marginBottom: '4px' }}>
                  Module Week Summary
                </p>
                <div>
                  <button onClick={handleOpen}
                    className="rounded-lg px-4 py-2 cursor-pointer"
                    style={{
                      backgroundColor: '#7200CA',
                      color: 'white',
                      fontSize: '14px',
                      fontWeight: 600
                    }}
                  >Week {module.weekNumber} Summary</button>
                   
                
                </div>
                
              </div>


             
            </div>

            <section>
            <h2 className="mb-1" style={{ fontSize: '18px', fontWeight: 600, color: '#1A1A2E' }}>
              Week {module.weekNumber} Resources
            </h2>
            <p className="mb-4" style={{ fontSize: '14px', color: '#6B7280' }}>
              Reference resources from your weekly program.
            </p>
            <div className="grid grid-cols-1 gap-[14px] md:grid-cols-2 lg:grid-cols-3">
              {staticResources.map((resource) => {
                const Icon = resource.icon;
                return (
                  <div
                    key={resource.id}
                    className="rounded-[12px] bg-white p-4 flex flex-col"
                    style={{ border: '0.5px solid #E9D5FF' }}
                  >
                    <div className="mb-3 inline-flex self-start rounded-[10px] p-2.5 " style={{ backgroundColor: '#F3E8FF' }}>
                      <Icon size={20} color="#7200CA" />
                    </div>
                    <h3 style={{ fontSize: '14px', color: '#1A1A2E', fontWeight: 600 }}>{resource.title}</h3>
                    <p style={{ fontSize: '13px', color: '#6B7280', lineHeight: 1.6 }}>{resource.description}</p>
                    <div className="pt-3">
                    {/* {resource.path && (
                      <button
                        onClick={() => navigate(resource.path)}
                        className="rounded-[8px] px-3 py-1.5"
                        style={{
                          border: '0.5px solid #C4B5FD',
                          color: '#7200CA',
                          backgroundColor: 'white',
                          fontSize: '12px',
                          fontWeight: 500,
                        }}
                      >
                        Open Resource
                      </button>
                    )} */}

                    {resource.downloadUrl && (
                      <a
                        href={resource.downloadUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        download={resource.fileName || true}
                        className="btn-download"
                        style={{
                          border: '0.5px solid #C4B5FD',
                          color: '#7200CA',
                          backgroundColor: 'white',
                          fontSize: '12px',
                          fontWeight: 500,
                          
                        }}
                      >
                        Download PDF
                      </a>
                    )}

                    {resource.links && (
                      <div>
                        <button
                          onClick={() => toggleResourceLinks(resource.id)}
                          className="rounded-[8px] px-3 py-1.5"
                          style={{
                            border: '0.5px solid #C4B5FD',
                            color: '#7200CA',
                            backgroundColor: 'white',
                            fontSize: '12px',
                            fontWeight: 500,
                          }}
                        >
                          View Resources
                        </button>

                        {expandedResourceIds[resource.id] && (
                          <div
                            className="mt-3 rounded-[10px] px-3 py-2"
                            style={{ border: '0.5px solid #E9D5FF', backgroundColor: '#F9FAFB' }}
                          >
                            <ul className="space-y-2">
                              {resource.links.map((link) => (
                                <li key={link.url || link.label}>
                                  {link.url ? (
                                  <span style={{}}>
                                  <a
                                    href={link.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="underline hover:opacity-90"
                                    style={{ fontSize: '13px', color: '#7200CA', fontWeight: 700 }}
                                  >
                                    {link.label}
                                    
                                    </a>
                                    <span style={{display: 'inline-block', marginLeft: '10px', fontSize: '13px', color: '#4c4c4c', fontWeight: 500, }}>
                                        
                                      {link.notes} 
                                    </span>
                                  </span>
                                  
                                  ) : (
                                    <span>
                                    <span style={{fontSize: '13px', color: '#7200CA', fontWeight: 700}}>
                                      {link.label} 
                                    </span>
                                    <span style={{display: 'inline-block', marginLeft: '10px', fontSize: '13px', color: '#4c4c4c', fontWeight: 500}}>
                                      {link.notes} 
                                    </span>
                                    </span>
                                  )}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

            {/* Previous Week Resources */}
            {(() => {
              const prevResources = sleepModuleData[weekKey!].resources;
              if (prevResources.length === 0) return null;
              return (
                <div className=" rounded-[12px] bg-white p-4" style={{ border: '0.5px solid #E9D5FF' }}>
                  <p style={{ fontSize: '13px', fontWeight: 600, color: '#1A1A2E', marginBottom: '12px' }}>
                    Resources
                  </p>
                  <div className="space-y-2">
                    {prevResources.map((resource) => (
                      <button
                        key={resource.id}
                        onClick={() => {
                          setSelectedResource({
                            id: resource.id,
                            title: resource.title,
                            description: resource.title,
                            duration: '',
                            videoUrl: resource.videoUrl,
                            kind: 'resource',
                            captionUrl: resource.captionUrl,
                          });
                          stopPlaceholderSimulation();
                          stopCountdown();
                        }}
                        className="w-full rounded-[8px] px-2 py-2 text-left transition-colors hover:bg-[#F9F7FF]"
                        style={
                          selectedResource?.id === resource.id
                            ? { borderLeft: '2px solid #7200CA', backgroundColor: '#F9F7FF' }
                            : {}
                        }
                      >
                        <div className="flex items-center gap-2">
                          <div
                            className=" relative flex h-[50px] w-[80px] items-center justify-center rounded-[6px]"
                            style={{ backgroundColor: '#1A1A2E' }}
                          >
                            <Play size={14} color="white" fill="white" opacity={0.7} />
                          </div>
                          <div className="min-w-0">
                            <p className="truncate" style={{ fontSize: '13px', color: '#1A1A2E', fontWeight: 500 }}>
                              {resource.title}
                            </p>
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })()}

            

            
            
            
          </div>
        </div>
      </div>

      

      {showCompletionModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-6"
          style={{ backgroundColor: 'rgba(26,26,46,0.5)' }}
        >
          <div className="w-full max-w-[440px] rounded-[16px] bg-white p-8 text-center">
            <CheckCircle size={48} color="#7200CA" className="mx-auto" />
            <h2 className="mt-4" style={{ fontSize: '20px', fontWeight: 700, color: '#1A1A2E' }}>
              Complete!
            </h2>
            <p className="mt-2" style={{ fontSize: '14px', color: '#6B7280' }}>
              You&apos;ve completed all videos for this week. Come back next week to continue your program.
            </p>

            {nextWeekKey && (
              nextModuleData?.unlocked ? (
                <button
                  onClick={() => navigate(`/modules/${weekSlugFromKey(nextWeekKey)}`)}
                  className="mt-5 w-full rounded-[10px] py-2.5"
                  style={{ background: 'linear-gradient(90deg, #6D28D9 0%, #5B21B6 100%)', color: 'white', fontSize: '14px', fontWeight: 600 }}
                >
                  Start Week {sleepWeekNumberFromKey(nextWeekKey)}
                </button>
              ) : (
                <p className="mt-5 text-center" style={{ fontSize: '13px', color: '#9CA3AF' }}>
                  {nextModuleData?.daysUntilUnlock > 0
                    ? `Week ${sleepWeekNumberFromKey(nextWeekKey)} available in ${nextModuleData.daysUntilUnlock} day${nextModuleData.daysUntilUnlock !== 1 ? 's' : ''}`
                    : `Complete all videos to unlock Week ${sleepWeekNumberFromKey(nextWeekKey)}`}
                </p>
              )
            )}

            <button
              onClick={() => navigate('/modules')}
              className="mt-3 w-full rounded-[10px] py-2.5"
              style={{
                border: '1px solid #7200CA',
                color: '#7200CA',
                backgroundColor: 'white',
                fontSize: '14px',
                fontWeight: 500,
              }}
            >
              Back to Modules
            </button>
          </div>
        </div>

        
      )
      
      }

      {isOpen &&  module && (
           <div className="fixed inset-0 z-[9999999] flex items-center justify-center p-4 isolate" style={{isolation: 'isolate'}} >

            <div className="absolute inset-0 bg-black/50" onClick={handleClose} />

              <div className="relative w-full max-w-3xl max-h-[95vh] overflow-y-auto rounded-2xl bg-white p-4 sm:p-6 md:p-8 shadow-2xl " style={{zIndex: 1,}} onClick={(e) => e.stopPropagation()} >

                   
                    {moduleSummaries.filter((resource) => resource.week === module.weekNumber).map((resource) => (
                      <div key={resource.week}>
                        {resource.contents}
                      </div>
              ))}
            </div>
          </div>
        )
      }

      {postVideoQuestion && (
           <div className="fixed inset-0 z-[9999999] flex items-center justify-center p-4 isolate" style={{isolation: 'isolate'}} >

            <div className="absolute inset-0 bg-black/50" />

              <div className="relative w-full max-w-3xl max-h-[95vh] overflow-y-auto rounded-2xl bg-white p-4 sm:p-6 md:p-8 shadow-2xl " style={{zIndex: 1,}} onClick={(e) => e.stopPropagation()} >

                   <div>
                  <label className="mb-2 block text-sm" style={{ color: '{#6c00c5}', fontSize: '24px' }}>
                    Did your care partner watch this session with you?
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {['All', 'Some', 'None'].map((opt) => (
                      <button
                        onClick={() => setPeople(opt as 'All' | 'Some' | 'None')}
                        className="rounded-full px-3 py-1.5 text-sm transition-all duration-200 hover:-translate-y-px"
                        style={{
                          fontSize: '18px',
                          backgroundColor: people === opt ? '#8a0ddd' : '#FFFFFF',
                          color: people === opt ? '#FFFFFF' : '#000000',
                          border: people === opt ? 'none' : '0.5px solid #e2a4ff',}}>{opt}</button>
                    ))}
                  </div>
                  <button
                    type='button'
                    onClick={handleCloseQuestion}
                    className="mt-4 rounded-lg bg-purple-600 px-4 py-2 text-white"
                  >
                    Close
                  </button>
                  
                </div>
                
            </div>
          </div>
        )
      }
    </PatientSidebarShell>
  );
}