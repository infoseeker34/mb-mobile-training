/**
 * Active Training Session Screen
 * 
 * Simple sequential walkthrough of training tasks with timer and completion tracking.
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  TouchableOpacity, 
  ActivityIndicator,
  Dimensions,
  ScrollView,
  AppState,
  AccessibilityInfo
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import YoutubePlayer from 'react-native-youtube-iframe';
import DirectVideoPlayer from '../../components/common/DirectVideoPlayer';
import ProtectedVideoPlayer from '../../components/common/ProtectedVideoPlayer';
import { protectedVideoOf } from '../../components/common/protectedMedia';
import { useAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import apiClient from '../../services/api/apiClient';
import planApi from '../../services/api/planApi';
import Glyph from '../../components/common/Glyph';
import Colors from '../../constants/Colors';
import Layout from '../../constants/Layout';
import Typography, { labelFor } from '../../constants/Typography';
import { useBrandColors } from '../../contexts/BrandThemeContext';
import { estimateSessionXP, itemKey, serverTotalXP } from './sessionXp';
import useIntervalClock from './useIntervalClock';
import useIntervalCues from './useIntervalCues';
import IntervalPanel from './IntervalPanel';
import { intervalsOf, summaryOf, totalClockOf, visibleReps } from './intervalDisplay';

const DOUBLE_TAP_GUARD_MS = 500; // taps on Finish or Skip this soon after an item ended are ignored

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const VIDEO_HEIGHT = SCREEN_WIDTH * 0.5; // Optimized for space usage

const KEEP_AWAKE_TAG = 'training-session';

// Keep-awake is a nicety: a rejection or a missing module must never reach the player.
// The module's calls are async (on web, releasing with no lock taken rejects), so catch both ways.
const attempt = (call) => {
  try {
    return Promise.resolve(call());
  } catch (e) {
    return Promise.reject(e);
  }
};
const releaseScreen = () => attempt(() => deactivateKeepAwake(KEEP_AWAKE_TAG)).catch(() => {});

const START_FAILURE_COPY = {
  assignment: {
    title: 'This assignment is no longer available',
    message: "Your coach may have cancelled it. Training now won't earn steam.",
  },
  plan: {
    title: 'This plan is no longer available',
    message: "Training now won't earn steam.",
  },
  rateLimited: {
    title: null,
    message: 'Too many attempts. Wait a minute, then try again.',
  },
  refused: {
    title: "You can't start this session",
    message: 'Go back and open the plan again. If this keeps happening, ask your coach.',
  },
  error: {
    title: null,
    message: "Couldn't start your session. Check your connection and try again.",
  },
};

const ActiveTrainingScreen = ({ route, navigation }) => {
  const { planData: initialPlanData, assignmentId, planId, programId } = route.params || {};
  const { primary: brandPrimary } = useBrandColors();
  
  const [planData, setPlanData] = useState(initialPlanData);
  const [loadingPlan, setLoadingPlan] = useState(!initialPlanData);
  const [planError, setPlanError] = useState(null);
  const [currentTaskIndex, setCurrentTaskIndex] = useState(0);
  const [timerActive, setTimerActive] = useState(false);
  const [timerPaused, setTimerPaused] = useState(false);
  const [timeRemaining, setTimeRemaining] = useState(0);
  const [completedTasks, setCompletedTasks] = useState([]);
  const [skippedTasks, setSkippedTasks] = useState([]);
  const [videoKey, setVideoKey] = useState(0);
  const [failedVideoKey, setFailedVideoKey] = useState(null);
  const [hasPlayed30sWarning, setHasPlayed30sWarning] = useState(false);
  const [lastBeepSecond, setLastBeepSecond] = useState(-1);
  const [sessionId, setSessionId] = useState(null);
  const [totalTrainingTime, setTotalTrainingTime] = useState(0); // Accumulated time in seconds
  const [taskStartTime, setTaskStartTime] = useState(null);
  const [serverXp, setServerXp] = useState(null); // totalXP from the complete response
  // Why the server refused to start a session: 'assignment' | 'plan' | 'error'. null = no refusal.
  const [startFailure, setStartFailure] = useState(null);
  // Seconds left on the running item's timer, kept in a ref so the auto-finish at 0 reads the
  // current value instead of the one from the render that scheduled it.
  const timeRemainingRef = useRef(0);
  const timerStartedRef = useRef(false);
  const minutesTrainedRef = useRef({}); // itemKey -> minutes trained, filled as items end
  const lastEndedAtRef = useRef(0); // when an item last ended: taps just after it are a double tap, not the next item's
  const endedItemsRef = useRef(new Set()); // itemKeys already completed or skipped: each ends once
  const autoFinishRef = useRef(null); // pending auto-finish timeout after the timer hits 0
  const sessionRecordsRef = useRef(null); // the session-start records (exact durations of interval items)
  const completedSessionRef = useRef(null); // sessionId already sent to /complete: sent once only
  const pauseRef = useRef(null); // latest pauseIntervals, for the AppState listener
  
  // Audio players using expo-audio
  const player30s = useAudioPlayer(require('../../assets/sounds/beep.mp3'));
  const player10s = useAudioPlayer(require('../../assets/sounds/beep.mp3'));
  // Using beep for completion since horn.mp3 is corrupted
  const playerComplete = useAudioPlayer(require('../../assets/sounds/beep.mp3'));

  // Cue sounds for interval tasks (IT P3.5). The complete sound is handleTaskComplete's, as before; the hook only primes it.
  const playerTick = useAudioPlayer(require('../../assets/sounds/tick.mp3'));
  const playerGo = useAudioPlayer(require('../../assets/sounds/go.mp3'));
  const playerRest = useAudioPlayer(require('../../assets/sounds/rest.mp3'));
  const cues = useIntervalCues({ tick: playerTick, go: playerGo, rest: playerRest, complete: playerComplete });

  // Interval tasks run on their own clock (IT P3.3); plain tasks keep the countdown above.
  // Sounds, voice and buzz hang off its callbacks (IT P3.5, see useIntervalCues.js).
  const intervalClock = useIntervalClock({
    onDone: () => {
      cues.onDone();
      handleTaskComplete();
    },
    onPhaseChange: cues.onPhaseChange,
    onSecondChange: cues.onSecondChange,
  });

  const tasks = planData?.tasks || [];
  const currentTask = tasks[currentTaskIndex];
  const currentIntervals = intervalsOf(currentTask);
  const isLastTask = currentTaskIndex === tasks.length - 1;
  const allTasksComplete = currentTaskIndex >= tasks.length;

  // Fetch plan data if not provided
  useEffect(() => {
    if (!initialPlanData && (planId || programId)) {
      fetchPlanData();
    }
  }, []);

  const fetchPlanData = async () => {
    try {
      setLoadingPlan(true);
      setPlanError(null);
      const id = planId || programId;
      const plan = await planApi.getProgramDetails(id);
      setPlanData(plan);
    } catch (error) {
      console.error('Error fetching plan data:', error);
      setPlanError('Failed to load training plan');
    } finally {
      setLoadingPlan(false);
    }
  };

  // Keep the screen on while a session is on screen; release it on the summary or when leaving.
  // Browsers drop a wake lock when the page is hidden, so activate again on every return to 'active'.
  const sessionOnScreen = !!planData && !startFailure && !allTasksComplete;
  useEffect(() => {
    if (!sessionOnScreen) return undefined;
    let released = false;
    const keepScreenOn = () => {
      attempt(() => activateKeepAwakeAsync(KEEP_AWAKE_TAG))
        // The player left before the lock was taken: let it go now.
        .then(() => { if (released) releaseScreen(); })
        .catch(() => {});
    };
    keepScreenOn();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        keepScreenOn();
      } else {
        // Leaving the app (background, lock, a hidden tab on web) pauses an interval task in the
        // phase and second where it left; coming back does not resume it (IT P3.4).
        pauseRef.current?.();
      }
    });
    return () => {
      released = true;
      subscription.remove();
      releaseScreen();
    };
  }, [sessionOnScreen]);

  // Cancel a pending auto-finish when the screen goes away
  useEffect(() => () => clearTimeout(autoFinishRef.current), []);

  // Configure audio mode on mount
  useEffect(() => {
    configureAudio();
  }, []);

  // Reset audio warning flags when task changes
  useEffect(() => {
    setHasPlayed30sWarning(false);
    setLastBeepSecond(-1);
    setTimerPaused(false);
    setVideoKey(prev => prev + 1); // Force video reload
    // Reset task start time for new task
    setTaskStartTime(null);
    timerStartedRef.current = false;
    intervalClock.stop();
    cues.stopSpeech();
  }, [currentTaskIndex]);

  // Start session when component mounts
  useEffect(() => {
    startTrainingSession();
  }, []);

  // Complete session when all tasks are done
  useEffect(() => {
    if (allTasksComplete && sessionId) {
      completeTrainingSession();
    }
  }, [allTasksComplete, sessionId]);

  // Timer effect with audio notifications
  useEffect(() => {
    let interval;
    if (timerActive && !timerPaused && timeRemaining > 0) {
      interval = setInterval(() => {
        setTimeRemaining(prev => {
          const newTime = prev - 1;
          timeRemainingRef.current = Math.max(newTime, 0);
          
          // Play 30 second warning
          if (newTime === 30 && !hasPlayed30sWarning) {
            player30s.seekTo(0);
            player30s.play();
            setHasPlayed30sWarning(true);
          }
          
          // Play beep for each of the last 10 seconds
          if (newTime <= 10 && newTime > 0 && newTime !== lastBeepSecond) {
            player10s.seekTo(0);
            player10s.play();
            setLastBeepSecond(newTime);
          }
          
          // Timer complete - play completion sound and auto-advance
          if (newTime <= 0) {
            setTimerActive(false);
            console.log('Timer expired, playing completion sound');
            // Play three quick beeps for completion
            playerComplete.seekTo(0);
            playerComplete.play();
            setTimeout(() => {
              playerComplete.seekTo(0);
              playerComplete.play();
            }, 300);
            setTimeout(() => {
              playerComplete.seekTo(0);
              playerComplete.play();
            }, 600);
            // Auto-finish the task after sounds play
            clearTimeout(autoFinishRef.current);
            autoFinishRef.current = setTimeout(() => {
              autoFinishRef.current = null;
              handleTaskComplete();
            }, 1500);
            return 0;
          }
          
          return newTime;
        });
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [timerActive, timerPaused, timeRemaining, hasPlayed30sWarning, lastBeepSecond]);

  const configureAudio = async () => {
    try {
      // Configure audio mode for maximum volume and override silent mode
      await setAudioModeAsync({
        playsInSilentModeIOS: true,
        shouldDuckAndroid: false,
        playThroughEarpieceAndroid: false,
      });
      
      // Set volume to maximum for all players
      player30s.volume = 1.0;
      player10s.volume = 1.0;
      playerComplete.volume = 1.0;
      playerTick.volume = 1.0;
      playerGo.volume = 1.0;
      playerRest.volume = 1.0;
      
      console.log('Audio configured successfully');
    } catch (error) {
      console.error('Error configuring audio mode:', error);
    }
  };

  const getYouTubeVideoId = (url) => {
    if (!url) return null;
    const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/;
    const match = url.match(regExp);
    return (match && match[2].length === 11) ? match[2] : null;
  };

  const isDirectVideoUrl = (url) => typeof url === 'string' && /^https:\/\/\S+$/i.test(url);

  // Media decision: media[0].kind when the server sends media, else primaryVideoUrl (older API).
  // Returns { kind: 'youtube', id }, { kind: 'direct', url } or { kind: 'protected', mediaId } (an
  // official video, played through a playback link), or null (any other URL, http:, Vimeo or
  // unknown kind counts as no media).
  const getPlayableMedia = (task) => {
    const official = protectedVideoOf(task);
    if (official) return { kind: 'protected', mediaId: official.mediaId };
    const first = Array.isArray(task?.media) ? task.media[0] : null;
    if (first && first.kind !== 'video') return null;
    const url = first ? (first.url || task.primaryVideoUrl) : task?.primaryVideoUrl;
    const id = getYouTubeVideoId(url);
    if (id) return { kind: 'youtube', id };
    if (isDirectVideoUrl(url) && !/vimeo\.com/i.test(url)) return { kind: 'direct', url };
    return null;
  };

  const asText = (value) => (Array.isArray(value) ? value.join(', ') : value);

  const renderInstructionsCard = (task) => {
    const sections = [
      ['Instructions', task?.instructions],
      ['Tips', task?.tips],
      ['Safety Notes', task?.safetyNotes],
      ['Equipment', task?.equipment],
    ].filter(([, v]) => v && (!Array.isArray(v) || v.length > 0));
    return (
      <ScrollView
        testID="instructions-card"
        style={styles.instructionsCard}
        contentContainerStyle={styles.instructionsContent}
      >
        {!task?.instructions && (
          <>
            <Text style={styles.instructionsTitle}>{task?.name}</Text>
            {!!task?.description && (
              <Text style={styles.instructionsText}>{task.description}</Text>
            )}
          </>
        )}
        {sections.map(([title, value]) => (
          <View key={title} style={styles.instructionsSection}>
            <Text style={styles.instructionsHeading}>{title}</Text>
            <Text style={styles.instructionsText}>{asText(value)}</Text>
          </View>
        ))}
      </ScrollView>
    );
  };

  const startTimer = () => {
    if (currentTask && currentIntervals) {
      // The interval clock owns the time; the one-second countdown stays idle (timeRemaining 0).
      setTimeRemaining(0);
      timeRemainingRef.current = 0;
      timerStartedRef.current = true;
      intervalClock.start(currentIntervals);
      setTimerActive(true);
      setTimerPaused(false);
      setTaskStartTime(new Date());
    } else if (currentTask) {
      setTimeRemaining(currentTask.timeTarget * 60); // Convert minutes to seconds
      timeRemainingRef.current = currentTask.timeTarget * 60;
      timerStartedRef.current = true;
      setTimerActive(true);
      setTimerPaused(false);
      // Track when this task actually starts
      setTaskStartTime(new Date());
    }
  };

  const pauseIntervals = () => {
    intervalClock.pause();
    cues.stopSpeech(); // a waiting or running utterance must not talk over the pause
    setTimerPaused(true);
    attempt(() => AccessibilityInfo.announceForAccessibility?.('Paused')).catch(() => {});
  };

  // Only a running interval task pauses when the app is left.
  pauseRef.current = () => {
    if (currentIntervals && timerActive && !timerPaused) pauseIntervals();
  };

  const toggleTimer = () => {
    if (!timerActive) {
      // Inside the tap, so iPhone Safari lets the cue sounds and voice play later (IT-S5 AC-8).
      if (currentIntervals) cues.prime();
      startTimer();
    } else if (currentIntervals) {
      if (timerPaused) {
        intervalClock.resume();
        setTimerPaused(false);
      } else {
        pauseIntervals();
      }
    } else {
      setTimerPaused(!timerPaused);
    }
  };

  // Start ending the current item. Returns false if it already ended (a late or repeated call),
  // so each plan item is completed or skipped exactly once.
  const beginEndingTask = () => {
    clearTimeout(autoFinishRef.current);
    autoFinishRef.current = null;
    if (!currentTask || endedItemsRef.current.has(itemKey(currentTask))) return false;
    // A second tap that lands after the screen moved on would end the next item; it can't be
    // a deliberate finish that fast.
    const now = Date.now();
    if (now - lastEndedAtRef.current < DOUBLE_TAP_GUARD_MS) return false;
    lastEndedAtRef.current = now;
    endedItemsRef.current.add(itemKey(currentTask));
    return true;
  };

  // Record the minutes the timer actually ran for the item that is ending (0 if it never started).
  // Returns the seconds trained when the interval clock ran, else null.
  const recordTimeTrained = () => {
    const intervalSeconds = currentIntervals ? intervalClock.trainedSeconds() : null;
    if (intervalSeconds !== null) {
      // Work and rest that ran, as exact minutes: the server's 1 s rule then sees what was trained.
      minutesTrainedRef.current[itemKey(currentTask)] = intervalSeconds / 60;
      return intervalSeconds;
    }
    const trainedSeconds = timerStartedRef.current
      ? Math.max(currentTask.timeTarget * 60 - timeRemainingRef.current, 0)
      : 0;
    minutesTrainedRef.current[itemKey(currentTask)] = Math.round((trainedSeconds / 60) * 100) / 100;
    return null;
  };

  const handleSkipTask = () => {
    if (!beginEndingTask()) return;
    const intervalSeconds = recordTimeTrained();
    // Add time spent on this task (even if skipped) to total. Interval tasks count work and rest
    // that ran, not get-ready or time paused.
    if (intervalSeconds !== null) {
      setTotalTrainingTime(prev => prev + intervalSeconds);
    } else if (taskStartTime) {
      const taskEndTime = new Date();
      const taskDuration = Math.floor((taskEndTime - taskStartTime) / 1000); // seconds
      setTotalTrainingTime(prev => prev + taskDuration);
    }
    
    setSkippedTasks(prev => [...prev, itemKey(currentTask)]);
    setTimerActive(false);
    
    if (!isLastTask) {
      setCurrentTaskIndex(currentTaskIndex + 1);
    } else {
      setCurrentTaskIndex(currentTaskIndex + 1); // Triggers completion
    }
  };

  const handleTaskComplete = () => {
    if (!beginEndingTask()) return;
    const intervalSeconds = recordTimeTrained();
    // Add time spent on this task to total (interval tasks: work and rest that ran)
    if (intervalSeconds !== null) {
      setTotalTrainingTime(prev => prev + intervalSeconds);
    } else if (taskStartTime) {
      const taskEndTime = new Date();
      const taskDuration = Math.floor((taskEndTime - taskStartTime) / 1000); // seconds
      setTotalTrainingTime(prev => prev + taskDuration);
    }
    
    setCompletedTasks(prev => [...prev, itemKey(currentTask)]);
    playerComplete.seekTo(0);
    playerComplete.play();
    setTimerActive(false);
    
    // Move to next task or finish
    if (!isLastTask) {
      setCurrentTaskIndex(currentTaskIndex + 1);
    } else {
      setCurrentTaskIndex(currentTaskIndex + 1); // Triggers completion
    }
  };

  const startTrainingSession = async () => {
    // Prevent duplicate session start attempts
    if (sessionId) {
      console.log('Session already initialized:', sessionId);
      return;
    }

    // Opened with only a plan id: the plan isn't loaded yet, so there is no programId to start with.
    // (Unchanged from before this card: such a screen runs without a session.)
    if (!planData) return;

    const startBody = {
      programId: planData.programId,
      assignmentId: assignmentId || null
    };

    try {
      const response = await apiClient.post('/api/gamification/sessions/start', startBody);

      if (response.data.status === 'success') {
        setSessionId(response.data.data.session.sessionId);
        sessionRecordsRef.current = response.data.data.session.performanceData ?? null;
        setTotalTrainingTime(0);
        console.log('✅ Training session started:', response.data.data.session.sessionId);
      }
    } catch (error) {
      // If there's already an active session, use it or abandon it
      if (error.response?.status === 400 && error.response?.data?.data?.activeSession) {
        const activeSession = error.response.data.data.activeSession;

        // If it's for the same program, reuse it
        if (activeSession.programId === planData.programId) {
          console.log('♻️ Reusing existing session for same program:', activeSession.sessionId);
          setSessionId(activeSession.sessionId);
          sessionRecordsRef.current = activeSession.performanceData ?? null;
          // Reset training time accumulator for resumed session
          setTotalTrainingTime(0);
        } else {
          // Different program - abandon the old session and start new one
          console.log('🔄 Abandoning old session for different program');
          try {
            await apiClient.post(`/api/gamification/sessions/${activeSession.sessionId}/abandon`);
            // Try starting again (but only once to prevent infinite loop)
            const retryResponse = await apiClient.post('/api/gamification/sessions/start', startBody);
            if (retryResponse.data.status === 'success') {
              setSessionId(retryResponse.data.data.session.sessionId);
              sessionRecordsRef.current = retryResponse.data.data.session.performanceData ?? null;
              setTotalTrainingTime(0);
              console.log('✅ New training session started:', retryResponse.data.data.session.sessionId);
            }
          } catch (retryError) {
            refuseStart(retryError);
          }
        }
      } else {
        refuseStart(error);
      }
    }
  };

  // The server won't give this player a session: stop anything running and show why, so the
  // player doesn't train a workout that records nothing.
  const refuseStart = (error) => {
    console.error('❌ Error starting training session:', error.message);
    clearTimeout(autoFinishRef.current);
    autoFinishRef.current = null;
    intervalClock.stop();
    setTimerActive(false);
    const status = error.response?.status;
    if (status === 404) {
      setStartFailure(assignmentId ? 'assignment' : 'plan');
    } else if (status === 429) {
      setStartFailure('rateLimited');
    } else if (status >= 400 && status < 500 && status !== 401) {
      // 403 (profile missing, account deactivated) and other 4xx: trying again won't change the answer
      setStartFailure('refused');
    } else {
      setStartFailure('error');
    }
  };

  // Start over from the first task once a retried start works.
  const retryStart = async () => {
    setStartFailure(null);
    completedSessionRef.current = null;
    sessionRecordsRef.current = null;
    intervalClock.stop();
    setCurrentTaskIndex(0);
    setCompletedTasks([]);
    setSkippedTasks([]);
    setTotalTrainingTime(0);
    setTimeRemaining(0);
    timeRemainingRef.current = 0;
    timerStartedRef.current = false;
    minutesTrainedRef.current = {};
    endedItemsRef.current = new Set();
    lastEndedAtRef.current = 0;
    await startTrainingSession();
  };

  const completeTrainingSession = async () => {
    try {
      if (!sessionId) {
        console.log('No session ID, skipping completion');
        return;
      }

      // Completion is sent once per session (the server replays the first answer anyway), so a
      // repeated trigger never changes the steam shown (IT-S4 AC-10).
      if (completedSessionRef.current === sessionId) return;
      completedSessionRef.current = sessionId;

      // Convert accumulated seconds to minutes
      // The server accepts a whole number of minutes from 1 to 1440
      const totalTime = Math.min(1440, Math.max(1, Math.ceil(totalTrainingTime / 60)));
      console.log(`Total training time: ${totalTime} minutes (${totalTrainingTime} seconds)`);

      // Build performance data for each task
      const performanceData = tasks.map(task => ({
        planTaskId: task.planTaskId,
        taskId: task.taskId,
        completed: completedTasks.includes(itemKey(task)),
        skipped: skippedTasks.includes(itemKey(task)),
        timeSpent: minutesTrainedRef.current[itemKey(task)] || 0
      }));

      const completionData = {
        totalTime,
        tasksCompleted: completedTasks.length,
        tasksTotal: tasks.length,
        performanceData,
        difficulty: planData.difficulty || 'medium'
      };

      console.log('Completing session with data:', completionData);

      const response = await apiClient.post(
        `/api/gamification/sessions/${sessionId}/complete`,
        completionData
      );
      
      if (response.data.status === 'success') {
        console.log('Training session completed successfully:', response.data.data);
        setServerXp(serverTotalXP(response.data.data));
      }
    } catch (error) {
      console.error('Error completing training session:', error);
    }
  };

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // The exact duration the server scores an interval item on: from the session-start record. A
  // record without it is a plain item (or a session started before the server sent it). Only when
  // the start response carried no records at all do we use the plan's own figure.
  const exactDurationOf = (task) => {
    const records = sessionRecordsRef.current;
    if (!Array.isArray(records)) return intervalsOf(task) ? task.durationSeconds : null;
    const mine = records.find(r => (r.planTaskId || r.taskId) === itemKey(task));
    return mine?.durationSeconds ?? null;
  };

  const calculateStats = () => {
    const totalTasks = tasks.length;
    const completed = completedTasks.length;
    const skipped = skippedTasks.length;
    // The server's XP once it arrives; until then (or if the API sends none) an estimate that
    // follows the server's rule, including the 60-minute cap.
    const totalXp = serverXp ?? estimateSessionXP(tasks.map(task => ({
      xpRate: task.xpPerMinute,
      timeTarget: task.timeTarget,
      durationSeconds: exactDurationOf(task),
      minutes: minutesTrainedRef.current[itemKey(task)] || 0,
      completed: completedTasks.includes(itemKey(task)),
    })));

    return { totalTasks, completed, skipped, totalXp };
  };

  // Loading state
  if (loadingPlan) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadingText}>Loading training plan...</Text>
        </View>
      </SafeAreaView>
    );
  }

  // Error state
  if (planError || !planData) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <View style={styles.errorContainer}>
          <Ionicons name="alert-circle" size={64} color={Colors.error} />
          <Text style={styles.errorText}>{planError || 'Failed to load training plan'}</Text>
          <TouchableOpacity 
            style={[styles.retryButton, { backgroundColor: brandPrimary }]}
            onPress={() => {
              if (planId || programId) {
                fetchPlanData();
              } else {
                navigation.goBack();
              }
            }}
          >
            <Text style={styles.retryButtonText}>
              {planId || programId ? 'Retry' : 'Go Back'}
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // The server refused to start the session
  if (startFailure) {
    const copy = START_FAILURE_COPY[startFailure];
    const canRetry = startFailure === 'error' || startFailure === 'rateLimited';
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <View style={styles.errorContainer}>
          <View accessible accessibilityRole="alert" style={styles.errorMessage}>
            <Ionicons name="alert-circle" size={64} color={Colors.error} />
            {copy.title && <Text style={styles.errorTitle}>{copy.title}</Text>}
            <Text style={styles.errorText}>{copy.message}</Text>
          </View>
          {canRetry && (
            <TouchableOpacity
              style={[styles.retryButton, { backgroundColor: brandPrimary }]}
              onPress={retryStart}
              accessibilityRole="button"
              accessibilityLabel="Try again"
            >
              <Text style={styles.retryButtonText}>Try again</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={canRetry ? styles.backButton : [styles.retryButton, { backgroundColor: brandPrimary }]}
            onPress={() => navigation.goBack()}
            accessibilityRole="button"
            accessibilityLabel="Back"
          >
            <Text style={canRetry ? styles.backButtonText : styles.retryButtonText}>Back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // Summary Screen
  if (allTasksComplete) {
    const stats = calculateStats();
    
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <ScrollView style={styles.summaryContainer}>
          <View style={styles.summaryHeader}>
            <Glyph name="steam" size={80} color={Colors.primary} />
            <Text style={styles.summaryTitle}>Session done.</Text>
            <Text style={styles.planName}>{planData?.name || 'Training Session'}</Text>
          </View>

          <View style={styles.statsContainer}>
            <View style={styles.statCard}>
              <Text style={[styles.statValue, { color: Colors.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>{stats.completed}</Text>
              <Text style={styles.statLabel}>Tasks Completed</Text>
            </View>
            
            <View style={styles.statCard}>
              <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>+{stats.totalXp}</Text>
              <Text style={styles.statLabel}>STEAM EARNED</Text>
            </View>
          </View>

          {stats.skipped > 0 && (
            <View style={styles.skippedInfo}>
              <Text style={styles.skippedText}>
                {stats.skipped} task{stats.skipped > 1 ? 's' : ''} skipped
              </Text>
            </View>
          )}

          <TouchableOpacity 
            style={[styles.doneButton, { backgroundColor: brandPrimary }]}
            onPress={() => navigation.goBack()}
          >
            <Text style={styles.doneButtonText}>Done</Text>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // Active Task Screen
  const media = getPlayableMedia(currentTask);
  const currentVideoKey = `video-${currentTaskIndex}-${videoKey}`;
  const showDirect = media?.kind === 'direct' && failedVideoKey !== currentVideoKey;
  const showYouTube = media?.kind === 'youtube';
  const showProtected = media?.kind === 'protected';

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <View style={styles.contentContainer}>
        {/* Compact Progress Indicator */}
        <View style={styles.progressContainer}>
          <View style={styles.progressHeader}>
            <Text style={styles.progressText}>
              Task {currentTaskIndex + 1}/{tasks.length}
            </Text>
            <Text style={styles.taskName}>{currentTask?.name}</Text>
          </View>
          <View style={styles.progressBar}>
            <View 
              style={[
                styles.progressFill, 
                { width: `${((currentTaskIndex + 1) / tasks.length) * 100}%` }
              ]} 
            />
          </View>
          {currentTask?.description && (
            <Text style={styles.taskDescription} numberOfLines={2}>
              {currentTask.description}
            </Text>
          )}
          {!!currentTask?.coachNotes && (
            <View style={styles.noteBanner}>
              <Text
                style={styles.noteText}
                numberOfLines={3}
                accessibilityLabel={`Coach note: ${currentTask.coachNotes}`}
              >
                {currentTask.coachNotes}
              </Text>
            </View>
          )}
        </View>

        {/* Optimized Video Player, or the instructions card when there is nothing to play */}
        {!showDirect && !showYouTube && !showProtected && renderInstructionsCard(currentTask)}
        {showProtected && (
          <ProtectedVideoPlayer
            key={`protected-${currentTaskIndex}-${media.mediaId}`}
            mediaId={media.mediaId}
            programId={planData?.programId || programId}
            label={`Task video: ${currentTask.name}`}
            containerStyle={styles.videoContainer}
            style={styles.directVideo}
            fallback={renderInstructionsCard(currentTask)}
          />
        )}
        {showDirect && (
          <View style={styles.videoContainer}>
            <DirectVideoPlayer
              key={currentVideoKey}
              url={media.url}
              label={`Task video: ${currentTask.name}`}
              style={styles.directVideo}
              onError={() => setFailedVideoKey(currentVideoKey)}
            />
          </View>
        )}
        {showYouTube && (
          <View style={styles.videoContainer}>
            <YoutubePlayer
              key={currentVideoKey}
              height={VIDEO_HEIGHT}
              videoId={media.id}
              play={false}
              onError={(error) => console.log('YouTube Player Error:', error)}
            />
          </View>
        )}

        {/* Compact Timer & Actions Combined */}
        <View style={styles.bottomSection}>
          <View style={styles.timerContainer}>
            <TouchableOpacity 
              style={styles.timerButton}
              onPress={toggleTimer}
              accessibilityRole="button"
              accessibilityLabel={!timerActive ? 'Start timer' : (timerPaused ? 'Resume' : 'Pause') + (currentIntervals ? ' intervals' : ' timer')}
            >
              <Ionicons 
                name={!timerActive ? "play" : (timerPaused ? "play" : "pause")} 
                size={28} 
                color={Colors.primary} 
              />
            </TouchableOpacity>
            
            {currentIntervals && cues.speechAvailable && (
              <TouchableOpacity
                style={styles.voiceToggle}
                onPress={cues.toggleVoice}
                accessibilityRole="switch"
                accessibilityLabel="Voice cues"
                accessibilityState={{ checked: cues.voiceOn }}
                aria-checked={cues.voiceOn}
              >
                <Ionicons
                  name={cues.voiceOn ? 'volume-high' : 'volume-mute'}
                  size={18}
                  color={Colors.primary}
                />
                <Text style={styles.voiceToggleText}>{cues.voiceOn ? 'Voice on' : 'Voice off'}</Text>
              </TouchableOpacity>
            )}

            {currentIntervals && timerActive && intervalClock.clock ? (
              <IntervalPanel
                clock={intervalClock.clock}
                rounds={currentIntervals.rounds}
                nextTaskName={tasks[currentTaskIndex + 1]?.name}
              />
            ) : (
            <View style={styles.timerInfo}>
              <Text style={styles.timerLabel}>
                {timerActive ? (timerPaused ? 'Paused' : 'Time Remaining') : 'Target'}
              </Text>
              <Text style={styles.timerDisplay}>
                {currentIntervals
                  ? totalClockOf(currentIntervals)
                  : timerActive ? formatTime(timeRemaining) : `${currentTask?.timeTarget || 0} min`}
              </Text>
              {currentIntervals && !timerActive && (
                <Text style={styles.timerLabel}>{summaryOf(currentIntervals)}</Text>
              )}
              {!timerActive && (
                <Text style={styles.timerHint} accessibilityRole="text">
                  Start the timer to earn steam for this task.
                </Text>
              )}
            </View>
            )}
          </View>

          {!!visibleReps(currentTask) && (
            <Text
              style={styles.repsText}
              accessibilityLabel={`Reps: ${visibleReps(currentTask)}`}
            >
              {visibleReps(currentTask)}
            </Text>
          )}

          {!!currentTask?.game?.name && (
            <View style={styles.gameBadge}>
              <Text style={styles.gameBadgeText}>
                🎮 Play on Magic Board: {currentTask.game.name}
              </Text>
            </View>
          )}

          <View style={styles.actionButtons}>
            <TouchableOpacity 
              style={[styles.actionButton, styles.skipButton]}
              onPress={handleSkipTask}
            >
              <Ionicons name="play-skip-forward" size={20} color={Colors.textSecondary} />
              <Text style={styles.skipButtonText}>Skip</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              style={[styles.actionButton, styles.finishButton, { backgroundColor: brandPrimary }]}
              onPress={handleTaskComplete}
            >
              <Ionicons name="checkmark-circle" size={20} color={Colors.onPrimary} />
              <Text style={styles.finishButtonText}>Finish</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  contentContainer: {
    flex: 1,
    justifyContent: 'space-between',
  },
  progressContainer: {
    paddingHorizontal: Layout.spacing.md,
    paddingTop: Layout.spacing.sm,
    paddingBottom: Layout.spacing.xs,
    backgroundColor: Colors.background,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Layout.spacing.xs,
  },
  progressText: {
    ...labelFor(Layout.fontSize.sm),
    color: Colors.textSecondary,
  },
  taskDescription: {
    ...Typography.body,
    fontSize: Layout.fontSize.sm,
    color: Colors.textSecondary,
    marginTop: Layout.spacing.xs,
    lineHeight: 18,
  },
  progressBar: {
    height: 4,
    backgroundColor: Colors.border,
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: Colors.primary,
  },
  taskName: {
    ...labelFor(Layout.fontSize.md),
    color: Colors.text,
  },
  videoContainer: {
    width: SCREEN_WIDTH,
    backgroundColor: Colors.background,
  },
  directVideo: {
    width: SCREEN_WIDTH,
    height: VIDEO_HEIGHT,
    backgroundColor: Colors.background,
  },
  noteBanner: {
    marginTop: Layout.spacing.xs,
    padding: Layout.spacing.xs,
    borderRadius: Layout.borderRadius.md,
    backgroundColor: Colors.card,
  },
  noteText: {
    ...Typography.body,
    fontSize: Layout.fontSize.sm,
    color: Colors.text,
    lineHeight: 18,
  },
  repsText: {
    ...Typography.body,
    fontSize: Layout.fontSize.sm,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginBottom: Layout.spacing.xs,
  },
  gameBadge: {
    alignSelf: 'center',
    paddingHorizontal: Layout.spacing.sm,
    paddingVertical: Layout.spacing.xs,
    borderRadius: Layout.borderRadius.md,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.primary,
    marginBottom: Layout.spacing.xs,
  },
  gameBadgeText: {
    ...labelFor(Layout.fontSize.sm),
    color: Colors.primary,
  },
  instructionsCard: {
    flex: 1,
    backgroundColor: Colors.surface,
    marginHorizontal: Layout.spacing.md,
    marginVertical: Layout.spacing.xs,
    borderRadius: Layout.borderRadius.md,
  },
  instructionsContent: {
    padding: Layout.spacing.md,
  },
  instructionsTitle: {
    ...labelFor(Layout.fontSize.lg),
    color: Colors.text,
    marginBottom: Layout.spacing.xs,
  },
  instructionsSection: {
    marginBottom: Layout.spacing.sm,
  },
  instructionsHeading: {
    ...labelFor(Layout.fontSize.sm),
    color: Colors.text,
    marginBottom: 2,
  },
  instructionsText: {
    ...Typography.body,
    fontSize: Layout.fontSize.md,
    color: Colors.text,
    lineHeight: 22,
  },
  bottomSection: {
    paddingHorizontal: Layout.spacing.md,
    paddingBottom: Layout.spacing.sm,
  },
  timerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Layout.spacing.sm,
    backgroundColor: Colors.surface,
    borderRadius: Layout.borderRadius.md,
    marginBottom: Layout.spacing.xs,
    gap: Layout.spacing.sm,
  },
  timerButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceToggle: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 44,
    minHeight: 44,
  },
  voiceToggleText: {
    ...labelFor(Layout.fontSize.xs),
    color: Colors.textSecondary,
  },
  timerInfo: {
    flex: 1,
    alignItems: 'center',
  },
  timerLabel: {
    ...labelFor(Layout.fontSize.xs),
    color: Colors.textSecondary,
  },
  timerDisplay: {
    ...Typography.display,
    fontSize: 28,
    color: Colors.primary,
  },
  actionButtons: {
    flexDirection: 'row',
    gap: Layout.spacing.xs,
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Layout.spacing.sm,
    borderRadius: Layout.borderRadius.md,
    gap: Layout.spacing.xs,
  },
  skipButton: {
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  skipButtonText: {
    ...labelFor(Layout.fontSize.md),
    color: Colors.text,
  },
  finishButton: {
    backgroundColor: Colors.primary,
  },
  finishButtonText: {
    ...labelFor(Layout.fontSize.md),
    color: Colors.onPrimary,
  },
  // Summary Screen Styles
  summaryContainer: {
    flex: 1,
  },
  summaryHeader: {
    alignItems: 'center',
    padding: Layout.spacing.xl,
    paddingTop: Layout.spacing.xxl,
  },
  summaryTitle: {
    ...Typography.display,
    fontSize: Layout.fontSize.xxl,
    color: Colors.text,
    marginTop: Layout.spacing.lg,
    marginBottom: Layout.spacing.sm,
  },
  planName: {
    ...Typography.body,
    fontSize: Layout.fontSize.lg,
    color: Colors.textSecondary,
  },
  statsContainer: {
    flexDirection: 'row',
    paddingHorizontal: Layout.spacing.lg,
    gap: Layout.spacing.md,
    marginBottom: Layout.spacing.lg,
  },
  statCard: {
    flex: 1,
    backgroundColor: Colors.surface,
    paddingVertical: Layout.spacing.xl,
    // md, not lg: "+9999" (91.2 px at 36 px) must fit at 320 pt
    paddingHorizontal: Layout.spacing.md,
    borderRadius: Layout.borderRadius.lg,
    alignItems: 'center',
  },
  statValue: {
    ...Typography.display,
    fontSize: 36,
    color: Colors.primary,
    marginBottom: Layout.spacing.xs,
  },
  statLabel: {
    ...labelFor(Layout.fontSize.sm),
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  timerHint: {
    ...Typography.body,
    fontSize: Layout.fontSize.sm,
    color: Colors.textSecondary,
    marginTop: Layout.spacing.xs,
  },
  skippedInfo: {
    marginHorizontal: Layout.spacing.lg,
    padding: Layout.spacing.md,
    backgroundColor: Colors.card,
    borderRadius: Layout.borderRadius.md,
    marginBottom: Layout.spacing.lg,
  },
  skippedText: {
    ...Typography.body,
    fontSize: Layout.fontSize.md,
    color: Colors.text,
    textAlign: 'center',
  },
  doneButton: {
    backgroundColor: Colors.primary,
    marginHorizontal: Layout.spacing.lg,
    padding: Layout.spacing.lg,
    borderRadius: Layout.borderRadius.lg,
    alignItems: 'center',
    marginBottom: Layout.spacing.xl,
  },
  doneButtonText: {
    ...labelFor(Layout.fontSize.lg),
    color: Colors.onPrimary,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Layout.spacing.xl,
  },
  loadingText: {
    ...Typography.body,
    fontSize: Layout.fontSize.md,
    color: Colors.textSecondary,
    marginTop: Layout.spacing.md,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Layout.spacing.xl,
  },
  errorText: {
    ...Typography.body,
    fontSize: Layout.fontSize.md,
    color: Colors.text,
    textAlign: 'center',
    marginTop: Layout.spacing.md,
    marginBottom: Layout.spacing.lg,
  },
  errorMessage: {
    alignItems: 'center',
  },
  errorTitle: {
    ...labelFor(Layout.fontSize.lg),
    color: Colors.text,
    textAlign: 'center',
    marginTop: Layout.spacing.md,
  },
  backButton: {
    marginTop: Layout.spacing.md,
    paddingHorizontal: Layout.spacing.xl,
    paddingVertical: Layout.spacing.md,
  },
  backButtonText: {
    ...labelFor(Layout.fontSize.md),
    color: Colors.text,
  },
  retryButton: {
    backgroundColor: Colors.primary,
    paddingHorizontal: Layout.spacing.xl,
    paddingVertical: Layout.spacing.md,
    borderRadius: Layout.borderRadius.md,
  },
  retryButtonText: {
    ...labelFor(Layout.fontSize.md),
    color: Colors.onPrimary,
  },
});

export default ActiveTrainingScreen;
