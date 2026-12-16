import { type ReactNode, useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router';
import {
  BarChart2,
  BookOpen,
  LayoutDashboard,
  LogOut,
  MessageCircle,
  NotebookPen,
  Settings,
  TrendingUp,
  Bell,
  X,
  BedDouble,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../contexts/useAuth';
import SleepLogModal from '../SleepLogModal';
import DietLogModal from '../DietLogModal';
import CogengageLogModal from '../CogengageLogModal';
import { useSleepLogs } from '../../hooks/useSleepLogs';
import { useDietLogs } from '../../hooks/useDietLogs';
import { useCogengageLogs } from '../../hooks/useCogLogs';
import { useReminders } from '../../hooks/useReminders';
import { toast } from 'sonner';
import Dummy from '../DummyDashboard';
import { modulesAPI, type ModuleType, type ModuleWithProgress, type ModulesSummary } from '../../utils/modulesAPI';


interface PatientSidebarShellProps {
  children: ReactNode;
}

const token = {
  white: '#FFFFFF',
  purple100: '#F3E9FB',
  sidebarInactive: '#888780',
  purple200: '#DAB6F2',
};

export default function PatientSidebarShell({ children }: PatientSidebarShellProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { signout } = useAuth();
  const { activeCount } = useReminders();

  const [sleepLogOpen, setSleepLogOpen] = useState(false);
  const { sleepLogs, addSleepLog } = useSleepLogs();
  const [sleepTipsOpen, setSleepTipsOpen] = useState(false);
  

  const [dietLogOpen, setDietLogOpen] = useState(false);
  const { dietLogs, addDietLog } = useDietLogs();
  const [dietTipsOpen, setDietTipsOpen] = useState(false);

  const [ cogengageLogOpen, setCogengageLogOpen] = useState(false);
  const { cogengageLogs, addCogengageLog } = useCogengageLogs();
  const [ cogengageTipsOpen, setCogengageTipsOpen] = useState(false);

  

  const [dietLocked, setDietLocked] = useState(true);
  const [cogengageLocked, setCogengageLocked] = useState(true);

  const [dietDaysLeft, setDietDaysLeft] = useState(0);
  const [cogengageDaysLeft, setCogengageDaysLeft] = useState(0);


  useEffect(() => {
    async function checkModuleLocks() {
      try {
        const sleepStartedAt = await modulesAPI.getFirstStartedAt('sleep');
        const elapsed = sleepStartedAt -  Date.now();

          if (sleepStartedAt) {
            const fiveWeeks = 35 * 24 * 60 * 60 * 1000;
            const unlocked = Date.now() >= sleepStartedAt + fiveWeeks;
            const dietRemaining = Math.max(0, fiveWeeks - elapsed)
            setDietDaysLeft(Math.ceil(dietRemaining / (24 * 60 * 60 * 1000)))

            setDietLocked(!unlocked);
          } else {
            setDietLocked(true);
          }

          if (sleepStartedAt) {
            const sixWeeks = 42 * 24 * 60 * 60 * 1000;
            const unlocked = Date.now() >= sleepStartedAt + sixWeeks;
            const cogengageRemaining = Math.max(0, sixWeeks - elapsed)
            setCogengageDaysLeft(Math.ceil(cogengageRemaining / (24 * 60 * 60 * 1000)))

            setCogengageLocked(!unlocked);
          } else {
            setCogengageLocked(true);
          }

        } catch (error) {
          console.error('Error')
    }
  }

    checkModuleLocks();
    
  }, []);


  const [isOpen, setIsOpen] = useState<boolean>(false);
  const handleOpen = () => setIsOpen(true);
  const handleClose = () => setIsOpen(false);

  const today = new Date().toDateString();

  const hasLoggedSleepToday = sleepLogs.some((log) => new Date(log.date).toDateString() === today);
  const hasLoggedDietToday = dietLogs.some((log) => new Date(log.date).toDateString() === today);
  const hasLoggedCogToday = cogengageLogs.some((log) => new Date(log.date).toDateString() === today);

  useEffect(() => {
    const handler = () => setSleepTipsOpen(true);
    window.addEventListener('open-sleep-tips', handler);
    return () => window.removeEventListener('open-sleep-tips', handler);
  }, []);

  useEffect(() => {
    const handleOpenSleepLog = () => {
       
      if (hasLoggedSleepToday) {
        setSleepLogOpen(true);
        toast.error("You've already logged your sleep for today. You may update your sleep log if you'd like.", {
          style : {
            fontSize: "18px"
          }
        });
      } else {
        setSleepLogOpen(true);
      }
    };
    window.addEventListener('open-sleep-log', handleOpenSleepLog);
    return () => window.removeEventListener('open-sleep-log', handleOpenSleepLog);
  }, [sleepLogs]);

  useEffect(() => {
    const handleOpenDietLog = () => {
      if (hasLoggedDietToday) {
        //setDietLogOpen(true);
        toast.error("You've already logged your diet for today. You may update your diet log if you'd like.", {
          style : {
            fontSize: "18px"
          }
        });
      } else {
        setDietLogOpen(true);
      }
    };
    window.addEventListener('open-diet-log', handleOpenDietLog);
    return () => window.removeEventListener('open-diet-log', handleOpenDietLog);
  }, [dietLogs]);

  useEffect(() => {
    const handleOpenCogengageLog = () => {
      if (hasLoggedCogToday) {
        setCogengageLogOpen(true);
        toast.error("You've already logged your cognitive engagement for today. You may update your log if you'd like.", {
          style : {
            fontSize: "18px"
          }
        });
      } else {
        setCogengageLogOpen(true);
      }
    };
    window.addEventListener('open-cogengage-log', handleOpenCogengageLog);
    return () => window.removeEventListener('open-cogengage-log', handleOpenCogengageLog);
  }, [cogengageLogs]);

  const navigationItems: Array<{
    label: string;
    icon: typeof Bell;
    path: string | null;
    action: (() => void) | null;
    badge?: number;
  }> = [
    { label: 'Dashboard', icon: LayoutDashboard, path: '/patient/testdashboard', action: null },
    { label: 'Weekly Modules', icon: BookOpen, path: '/modules', action: null },
    { label: 'Dummy Weekly Modules', icon: BookOpen, path: '/dummymodules', action: null },
    { label: 'Wellness Logs', icon: NotebookPen, path: null, action: handleOpen},
    { label: 'Sleep Analysis', icon: BarChart2, path: '/patient/sleep-analytics', action: null },
    { label: 'My Progress', icon: TrendingUp, path: '/patient/progress', action: null },
    { label: 'Messages', icon: MessageCircle, path: '/patient/messages', action: null },
    { label: 'Reminders', icon: Bell, path: '/patient/reminders', action: null, badge: activeCount },
  ];

  

  const handleSignOut = async () => {
    await signout();
    navigate('/');
  };

  const navButtonStyle = (isActive: boolean) => ({
    fontSize: '15px',
    fontWeight: 400,
    color: isActive ? '#6D28D9' : token.sidebarInactive,
    borderLeft: isActive ? '2px solid #6D28D9' : '2px solid transparent',
    borderRadius: '10px',
    paddingTop: '10px',
    paddingBottom: '10px',
    paddingLeft: '16px',
    paddingRight: '16px',
  });

  

  return (
    <div className="flex min-h-screen" style={{ backgroundColor: '#F9FAFB' }}>
      <aside
        className="relative flex flex-col w-72 h-screen shrink-0 sticky top-0"
        style={{ backgroundColor: token.white, borderRight: `0.5px solid ${token.purple100}` }}
      >
        <nav className="p-4 space-y-2 flex-1 overflow-y-auto">
          {navigationItems.map((item) => {
            const Icon = item.icon;
            const isActive = item.action 
              ? isOpen 
              : !isOpen && location.pathname === item.path;
            return (
              <button
                key={item.label}
                onClick={() => {
                  if (item.action) {
                    item.action();
                  } else if (item.path) {
                    navigate(item.path);
                  }
                }}
                className="w-full flex items-center justify-start space-x-3 rounded-xl transition-all duration-200 hover:bg-[#F3E8FF]"
                style={navButtonStyle(isActive)}
              >
                <div className="relative flex-shrink-0">
                  <Icon size={18} strokeWidth={1.5} color={isActive ? '#6D28D9' : '#6B7280'} />
                  {item.badge != null && item.badge > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 bg-[#6D28D9] rounded-full flex items-center justify-center text-[11px] text-white font-bold">
                      {item.badge > 9 ? '9+' : item.badge}
                    </span>
                  )}
                </div>
                <span className="whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="mt-auto p-4 space-y-2 shrink-0" style={{ borderTop: `0.5px solid ${token.purple100}` }}>
          <button
            onClick={() => navigate('/patient/settings')}
            className="w-full flex items-center justify-start space-x-3 rounded-xl transition-all duration-200 hover:bg-[#F3E8FF]"
            style={navButtonStyle(location.pathname === '/patient/settings')}
          >
            <Settings size={18} strokeWidth={1.5} color={location.pathname === '/patient/settings' ? '#6D28D9' : '#6B7280'} className="flex-shrink-0" />
            <span className="whitespace-nowrap">Settings</span>
          </button>
          <button
            onClick={handleSignOut}
            className="w-full flex items-center justify-start space-x-3 rounded-xl transition-all duration-200 hover:bg-[#F3E8FF]"
            style={navButtonStyle(false)}
          >
            <LogOut size={18} strokeWidth={1.5} color="#6B7280" className="flex-shrink-0" />
            <span className="whitespace-nowrap">Sign Out</span>
          </button>
        </div>
      </aside>

      <main className="flex-1 min-w-0">{children}</main>

      {isOpen &&  (
          
           <div className="fixed inset-0 z-[9] flex items-center justify-center p-4 isolate" style={{isolation: 'isolate'}} >

            <div className="absolute inset-0 bg-black/50" onClick={handleClose} />

              <div className="relative w-full max-w-3xl max-h-[95vh] overflow-y-auto rounded-2xl bg-white p-4 sm:p-6 md:p-8 shadow-2xl " style={{zIndex: 1,}} onClick={(e) => e.stopPropagation()} >
                <h2
                  className="items-center justify-center"
                  style={{
                    padding: '10px',
                    color: '#7200CA',
                    textAlign: 'center',
                    fontSize: '44px'
                  }}
                 >
                  <strong>Wellness Logs</strong>
                </h2>
              <div className='flex flex-row items-center gap-3 justify-center' style={{alignItems:'center'}}>
                <button
                className="rounded-lg px-4 py-2 cursor-pointer "
                style={{
                  backgroundColor: '#7200CA',
                  color: 'white',
                  fontSize: '24px',
                  fontWeight: 600,
                  marginTop: '3%'
                }}
                onClick={() => window.dispatchEvent(new Event('open-sleep-log'))}
                >Sleep Log
                <div className="flex items-center justify-center gap-2">
                  <input
                    type="checkbox"
                    checked={hasLoggedSleepToday}
                    readOnly
                    className="w-4 h-4 accent-purple-200 w-[25%] h-auto aspect-square"
                  />
                </div></button>

                <button
                className="rounded-lg px-4 py-2 cursor-pointer  "
                disabled={dietLocked}
                style={{
                  backgroundColor: '#7200CA',
                  color: 'white',
                  fontSize: '24px',
                  fontWeight: 600,
                  marginTop: '3%',
                  cursor: dietLocked ? 'not-allowed' : 'pointer',
                  opacity: dietLocked ? 0.5 : 1,
                }}
                onClick={() => window.dispatchEvent(new Event('open-diet-log'))}
                
                >Diet Log
                {dietLocked && (<p className="mt-2 text-sm text-gray-400"> Unlocks in {dietDaysLeft} {dietDaysLeft === 1 ? 'day' : 'days'}</p>)}
                {!dietLocked && (<div className="flex items-center justify-center gap-2">
                  <input
                    type="checkbox"
                    checked={hasLoggedDietToday}
                    readOnly
                    className="w-4 h-4 accent-purple-200 w-[25%] h-auto aspect-square"
                  />
                </div>)}
                
                </button>

                <button
                className="rounded-lg px-4 py-2 cursor-pointer  "
                disabled={cogengageLocked}
                
                style={{
                  backgroundColor: '#7200CA',
                  color: 'white',
                  fontSize: '24px',
                  fontWeight: 600,
                  marginTop: '3%',
                  cursor: dietLocked ? 'not-allowed' : 'pointer',
                  opacity: dietLocked ? 0.5 : 1,
                }}
                onClick={() => window.dispatchEvent(new Event('open-cogengage-log'))}
                >Cognitive Log
                {cogengageLocked && (<p className="mt-2 text-sm text-gray-400"> Unlocks in {cogengageDaysLeft} {cogengageDaysLeft === 1 ? 'day' : 'days'}</p>)}
                {!cogengageLocked && (<div className="flex items-center justify-center gap-2">
                  <input
                    type="checkbox"
                    checked={hasLoggedCogToday}
                    readOnly
                    className="w-4 h-4 accent-purple-200 w-[16%] h-auto aspect-square"
                  />
                </div>)}
                </button>
              </div>

                <button
                className="rounded-lg px-4 py-2 cursor-pointer flex justify-end"
                style={{
                  backgroundColor: '#7200CA',
                  color: 'white',
                  fontSize: '14px',
                  fontWeight: 600,
                  marginTop: '3%'
                }}
                onClick={handleClose}
                >Close</button>
                   
            </div>
          </div>
        )
      }

      <SleepLogModal
          isOpen={sleepLogOpen}
          onClose={() => setSleepLogOpen(false)}
          onSubmit={async (data) => {
            await addSleepLog(data);
            setSleepLogOpen(false);
          }}
        />

      <DietLogModal
          isOpen={dietLogOpen}
          onClose={() => setDietLogOpen(false)}
          onSubmit={async (data) => {
            await addDietLog(data);
            setDietLogOpen(false);
          }}
        />

      <CogengageLogModal
          isOpen={cogengageLogOpen}
          onClose={() => setCogengageLogOpen(false)}
          onSubmit={async (data) => {
            await addCogengageLog(data);
            setCogengageLogOpen(false);
          }}
        />
        

        

        

      {/* Sleep Tips Modal */}
                  {sleepTipsOpen && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                      <div className="absolute inset-0 bg-black/40" onClick={() => setSleepTipsOpen(false)}></div>
                      <div className="relative w-full max-w-[850px] rounded-2xl bg-white p-5" style={{border: `6px solid ${token.purple200}`, backgroundColor: '#fbf5ff' }}>
                        <div className="mb-4 flex items-center justify-between">
                          <h3 style={{ 
                            fontSize: '21px', 
                            fontWeight: 700, 
                            color: '#5018a9', 
                            }}>
                              Sleep Tips</h3>
                          <button
                            onClick={() => setSleepTipsOpen(false)}
                            className="rounded-md p-1 transition-all duration-200 hover:bg-[#F3E8FF] hover:scale-105 active:scale-100"
                          >
                            <X size={18} strokeWidth={1.5} color="#1A1A2E" />
                          </button>
                        </div>
            
                        <details open className="mb-4">
                          <summary
                            className="flex cursor-pointer items-center gap-2"
                            style={{
                              fontSize: '20px',
                              fontWeight: 600,
                              color: '#5018a9',
                              padding: '12px 0',
                              borderBottom: '0.5px solid #060708',
                            }}
                          >
                            <BedDouble size={16} strokeWidth={1.5} color="#060708" />
                            Stimulus Control
                          </summary>
                          <ul className="mt-3 list-disc pl-6" style={{ color: '#060708', fontSize: '20px', lineHeight: 1.7 }}>
                            <li>Don&apos;t use your bed for anything other than sleep and sex</li>
                            <li>If you can&apos;t fall asleep within 15–20 min: 
                              <ul className="list-disc pl-6" style={{ color: '#060708', fontSize: '20px', lineHeight: 1.7 }}>
                                <li>Leave the bed and do something relaxing in another room</li>
                                <li>Return only when sleepy</li>
                              </ul>
                              </li>
                            <li>If you wake up and can&apos;t fall back asleep within 20 minutes, follow the rule above</li>
                            <li>Avoid napping during the day</li>
                            <li>Maintain a regular bedtime and wake time every day</li>
                          </ul>
                        </details>
            
                        <details open>
                          <summary
                            className="flex cursor-pointer items-center gap-2"
                            style={{
                              fontSize: '20px',
                              fontWeight: 600,
                              color: '#5018a9',
                              padding: '12px 0',
                              borderBottom: '0.5px solid #060708',
                              //backgroundColor: token.purple100,
                            }}
                          >
                            <Sparkles size={16} strokeWidth={1.5} color="#060708" />
                            Sleep Hygiene
                          </summary>
                          <ul className="mt-3 list-disc pl-6" style={{ color: '#060708', fontSize: '20px', lineHeight: 1.7 }}>
                            <li>Avoid caffeine after noon</li>
                            <li>Avoid exercise within 2 hours of bedtime</li>
                            <li>Avoid nicotine within 2 hours of bedtime</li>
                            <li>Avoid alcohol within 2 hours of bedtime</li>
                            <li>Avoid heavy meals within 2 hours of bedtime</li>
                            <li>Avoid screen time within 1 hour of bedtime</li>
                          </ul>
                        </details>
                      </div>
                    </div>
                  )}
    </div>
  );
}