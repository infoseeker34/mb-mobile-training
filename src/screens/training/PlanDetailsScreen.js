/**
 * Plan Details Screen
 * 
 * Mobile-first view for training plan details with intro video and collapsible task sections.
 * Prioritizes video content and task overview, with expandable sections for tips, instructions, and safety.
 */

import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  ScrollView, 
  TouchableOpacity, 
  ActivityIndicator,
  Dimensions,
  Linking,
  Alert
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Glyph from '../../components/common/Glyph';
import { protectedVideoOf } from '../../components/common/protectedMedia';
import { getPlaybackLink } from '../../services/api/playbackApi';
import YoutubePlayer from 'react-native-youtube-iframe';
import { useAuth } from '../../contexts/AuthContext';
import planApi from '../../services/api/planApi';
import assignmentApi from '../../services/api/assignmentApi';
import AssignmentModal from '../../components/AssignmentModal';
import Colors from '../../constants/Colors';
import Layout from '../../constants/Layout';
import Typography, { labelFor } from '../../constants/Typography';
import { useBrandColors } from '../../contexts/BrandThemeContext';
import { intervalsOf, intervalMeta, visibleReps } from './intervalDisplay';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const VIDEO_HEIGHT = SCREEN_WIDTH * 0.5625; // 16:9 aspect ratio

// Phases in session order. Anything else (no phase, or a phase from a newer server) is unphased.
const PHASES = [
  { value: 'warm_up', label: 'Warm-up' },
  { value: 'technical', label: 'Technical' },
  { value: 'game', label: 'Game' },
  { value: 'cool_down', label: 'Cool-down' },
];

// Unphased tasks first (no header), then one group per phase that has tasks. Saved order is kept within a group.
const groupTasksByPhase = (tasks = []) => {
  const known = new Set(PHASES.map((p) => p.value));
  const groups = [{ label: null, tasks: tasks.filter((t) => !known.has(t.phase)) }];
  PHASES.forEach(({ value, label }) => groups.push({ label, tasks: tasks.filter((t) => t.phase === value) }));
  return groups.filter((g) => g.tasks.length > 0);
};

// XP comes from the server; older APIs only send timeTarget and xpPerMinute.
const taskXp = (task) => task.xp ?? task.timeTarget * task.xpPerMinute;

const PlanDetailsScreen = ({ route, navigation }) => {
  const { assignmentId, programId, programName = 'Training Plan' } = route.params || {};
  const { user } = useAuth();
  const { primary: brandPrimary } = useBrandColors();
  
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [planData, setPlanData] = useState(null);
  const [expandedSections, setExpandedSections] = useState({});
  
  // Assignment state
  const [assignmentLoading, setAssignmentLoading] = useState(false);
  const [currentAssignment, setCurrentAssignment] = useState(null);
  const [assignmentType, setAssignmentType] = useState(null); // 'personal' | 'team' | null
  const [showAssignmentModal, setShowAssignmentModal] = useState(false);

  // The server lets the assigner, org admins/managers and system admins change a personal
  // assignment. The app offers the edit only to the assigner and system admins; the server decides.
  const canEditPersonalAssignment =
    !!user?.isSystemAdmin ||
    (!!currentAssignment?.assignedBy && currentAssignment.assignedBy === user?.userId);

  useEffect(() => {
    fetchPlanDetails();
    if (user?.userId) {
      checkAssignmentStatus();
    }
  }, [programId, user?.userId]);

  const fetchPlanDetails = async () => {
    try {
      setLoading(true);
      setError(null);
      
      // Fetch program details with tasks from API
      const program = await planApi.getProgramDetails(programId);
      
      setPlanData(program);
      setLoading(false);
      
    } catch (err) {
      console.error('Error fetching plan details:', err);
      setError(err.message || 'Failed to load plan details');
      setLoading(false);
    }
  };

  const checkAssignmentStatus = async () => {
    if (!user?.userId || !programId) return;
    
    try {
      setAssignmentLoading(true);
      
      // Check if this program is assigned to the user
      const result = await assignmentApi.checkProgramAssignment(user.userId, programId);
      
      console.log('Assignment check result:', result);
      
      if (result.isAssigned) {
        setCurrentAssignment(result.assignment);
        setAssignmentType(result.assignmentType);
      } else {
        setCurrentAssignment(null);
        setAssignmentType(null);
      }
    } catch (err) {
      console.error('Error checking assignment status:', err);
      // Don't show error to user, just log it
    } finally {
      setAssignmentLoading(false);
    }
  };

  const handleSaveAssignment = async (assignmentData) => {
    if (!user?.userId) {
      Alert.alert('Error', 'You must be logged in to create assignments');
      return;
    }

    try {
      if (currentAssignment && assignmentType === 'personal') {
        // Update existing personal assignment
        await assignmentApi.updateAssignment(currentAssignment.assignmentId, assignmentData);
        Alert.alert('Success', 'Training schedule updated successfully');
      } else {
        // Create new personal assignment
        const newAssignment = await assignmentApi.createAssignment({
          ...assignmentData,
          programId,
          assignedToUser: user.userId,
        });
        Alert.alert('Success', 'Training plan added to your schedule');
      }
      
      // Refresh assignment status
      await checkAssignmentStatus();
    } catch (error) {
      console.error('Error saving assignment:', error);
      throw error; // Let modal handle the error display
    }
  };

  const toggleSection = (taskId, section) => {
    const key = `${taskId}-${section}`;
    setExpandedSections(prev => ({
      ...prev,
      [key]: !prev[key]
    }));
  };

  const isSectionExpanded = (taskId, section) => {
    const key = `${taskId}-${section}`;
    return expandedSections[key] || false;
  };

  const getYouTubeVideoId = (url) => {
    if (!url) return null;
    const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/;
    const match = url.match(regExp);
    return (match && match[2].length === 11) ? match[2] : null;
  };

  const openVideo = (url) => {
    if (url) {
      Linking.openURL(url);
    }
  };

  // An official video has no address of its own: get a short-lived playback link when the player
  // asks for it (TL P5.10), and say so if that fails.
  const openProtectedVideo = async (mediaId) => {
    try {
      const { url } = await getPlaybackLink(mediaId, programId);
      await Linking.openURL(url);
    } catch (error) {
      Alert.alert('Error', "We couldn't open this video right now. Please try again.");
    }
  };

  const renderIntroVideo = () => {
    if (!planData.introVideoUrl) {
      console.log('No introVideoUrl found');
      return null;
    }

    console.log('Original video URL:', planData.introVideoUrl);
    const videoId = getYouTubeVideoId(planData.introVideoUrl);
    console.log('Extracted video ID:', videoId);
    
    if (!videoId) {
      console.log('Failed to extract video ID');
      return null;
    }

    return (
      <View style={styles.videoContainer}>
        <Text style={styles.videoTitle}>Introduction Video</Text>
        <View style={styles.video}>
          <YoutubePlayer
            height={VIDEO_HEIGHT}
            videoId={videoId}
            play={false}
            onError={(error) => console.log('YouTube Player Error:', error)}
          />
        </View>
      </View>
    );
  };

  const renderCollapsibleSection = (taskId, section, title, content, icon) => {
    if (!content || (Array.isArray(content) && content.length === 0)) return null;
    
    const isExpanded = isSectionExpanded(taskId, section);
    const displayContent = Array.isArray(content) ? content.join('\n') : content;

    return (
      <View style={styles.collapsibleSection}>
        <TouchableOpacity
          style={styles.collapsibleHeader}
          onPress={() => toggleSection(taskId, section)}
          activeOpacity={0.7}
        >
          <View style={styles.collapsibleHeaderLeft}>
            <Ionicons name={icon} size={18} color={Colors.primary} />
            <Text style={styles.collapsibleTitle}>{title}</Text>
          </View>
          <Ionicons 
            name={isExpanded ? 'chevron-up' : 'chevron-down'} 
            size={20} 
            color={Colors.textSecondary} 
          />
        </TouchableOpacity>
        
        {isExpanded && (
          <View style={styles.collapsibleContent}>
            <Text style={styles.collapsibleText}>{displayContent}</Text>
          </View>
        )}
      </View>
    );
  };

  const renderTask = (task, index) => {
    const totalXp = taskXp(task);
    const cardKey = task.planTaskId || task.taskId;
    
    return (
      <View key={cardKey} style={styles.taskCard}>
        <View style={styles.taskHeader}>
          <View style={styles.taskNumberBadge}>
            <Text style={styles.taskNumber}>{index + 1}</Text>
          </View>
          <View style={styles.taskHeaderContent}>
            <Text style={styles.taskName}>{task.name}</Text>
            {task.description && (
              <Text style={styles.taskDescription}>{task.description}</Text>
            )}
          </View>
        </View>

        <View style={styles.taskMeta}>
          <View style={styles.taskMetaItem}>
            <Ionicons name="time-outline" size={16} color={Colors.primary} />
            {intervalsOf(task) ? (
              <Text style={styles.taskMetaText}>{intervalMeta(intervalsOf(task))}</Text>
            ) : (
              <Text style={styles.taskMetaText}>{task.timeTarget} min</Text>
            )}
          </View>
          <View style={styles.taskMetaItem}>
            <Ionicons name="trophy-outline" size={16} color={Colors.primary} />
            <Text style={styles.taskMetaText}>{totalXp} steam</Text>
          </View>
          {!!visibleReps(task) && (
            <View style={styles.taskMetaItem}>
              <Ionicons name="repeat-outline" size={16} color={Colors.primary} />
              <Text style={styles.taskMetaText}>Reps: {visibleReps(task)}</Text>
            </View>
          )}
        </View>

        {task.game && (
          <View style={styles.gameBadge}>
            <Text style={styles.gameBadgeText}>🎮 Play on Magic Board: {task.game.name}</Text>
          </View>
        )}

        {(task.primaryVideoUrl || protectedVideoOf(task)) && (
          <TouchableOpacity
            style={styles.taskVideoButton}
            onPress={() => {
              const official = protectedVideoOf(task);
              if (official) openProtectedVideo(official.mediaId);
              else openVideo(task.primaryVideoUrl);
            }}
          >
            <Ionicons name="play-circle-outline" size={20} color={Colors.primary} />
            <Text style={styles.taskVideoButtonText}>Watch Demo</Text>
          </TouchableOpacity>
        )}

        {renderCollapsibleSection(cardKey, 'instructions', 'Instructions', task.instructions, 'list-outline')}
        {renderCollapsibleSection(cardKey, 'tips', 'Tips', task.tips, 'bulb-outline')}
        {renderCollapsibleSection(cardKey, 'safety', 'Safety Notes', task.safetyNotes, 'shield-checkmark-outline')}
        {renderCollapsibleSection(cardKey, 'equipment', 'Equipment', task.equipment, 'fitness-outline')}
      </View>
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadingText}>Loading plan details...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (error) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.errorContainer}>
          <Ionicons name="alert-circle" size={64} color={Colors.error} />
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity style={[styles.retryButton, { backgroundColor: brandPrimary }]} onPress={fetchPlanDetails}>
            <Text style={styles.retryButtonText}>Retry</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  if (!planData) return null;

  const taskGroups = groupTasksByPhase(planData.tasks);
  // The order shown is the order the session plays: ActiveTraining walks planData.tasks in order.
  const listedTasks = taskGroups.flatMap((g) => g.tasks);
  const sessionPlanData = { ...planData, tasks: planData.tasks ? listedTasks : planData.tasks };
  const planTotalXp = planData.totalXp ?? listedTasks.reduce((sum, t) => sum + taskXp(t), 0);

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <Ionicons name="arrow-back" size={24} color={Colors.text} />
        </TouchableOpacity>
        <View style={styles.headerContent}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {planData.name}
          </Text>
          {assignmentType && (
            <View style={styles.scheduledBadge}>
              <Ionicons name="calendar" size={12} color={Colors.primary} />
              <Text style={styles.scheduledBadgeText}>Scheduled</Text>
            </View>
          )}
        </View>
        <View style={styles.headerRight} />
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {renderIntroVideo()}

        <View style={styles.planInfo}>
          <View style={styles.planHeader}>
            <Text style={styles.planName}>{planData.name}</Text>
            <View style={styles.planBadges}>
              <View style={styles.difficultyBadge}>
                <Text style={styles.difficultyText}>
                  {planData.difficulty}
                </Text>
              </View>
              <View style={styles.categoryBadge}>
                <Text style={styles.categoryText}>{planData.sportCategory}</Text>
              </View>
            </View>
          </View>

          {planData.description && (
            <Text style={styles.planDescription}>{planData.description}</Text>
          )}

          <View style={styles.planStats}>
            <View style={styles.statItem}>
              <Ionicons name="time-outline" size={20} color={Colors.primary} />
              <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>{planData.estimatedDuration ?? 0}</Text>
              <Text style={styles.statLabel}>minutes</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Ionicons name="list-outline" size={20} color={Colors.primary} />
              <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>{planData.tasks?.length || 0}</Text>
              <Text style={styles.statLabel}>tasks</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Glyph name="steam" size={20} color={Colors.primary} />
              <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>{planTotalXp}</Text>
              <Text style={styles.statLabel}>STEAM</Text>
            </View>
          </View>
          {planData.estimatedDuration > 60 && (
            <Text style={styles.xpLimitNote}>Steam counts for the first 60 minutes of each session.</Text>
          )}
        </View>

        <View style={styles.tasksSection}>
          <Text style={styles.sectionTitle}>Training Tasks</Text>
          {taskGroups.map((group) => (
            <React.Fragment key={group.label || 'unphased'}>
              {group.label && (
                <Text style={styles.phaseHeader} accessibilityRole="header" numberOfLines={1}>
                  {group.label}
                </Text>
              )}
              {group.tasks.map((task) => renderTask(task, listedTasks.indexOf(task)))}
            </React.Fragment>
          ))}
        </View>

        <View style={styles.bottomPadding} />
      </ScrollView>

      <View style={styles.footer}>
        {assignmentType === 'team' ? (
          // Team assignment: Only Start Training button
          <View style={styles.footerButtons}>
            <TouchableOpacity 
              accessibilityRole="button"
              accessibilityLabel="Full steam ahead"
              style={[styles.actionButton, styles.primaryButton, { backgroundColor: brandPrimary }]}
              onPress={() => navigation.navigate('ActiveTraining', { 
                planData: sessionPlanData, 
                assignmentId: currentAssignment?.assignmentId 
              })}
            >
              <Glyph name="full-ahead" size={20} color={Colors.onPrimary} />
              <Text style={styles.actionButtonText}>FULL STEAM AHEAD</Text>
            </TouchableOpacity>
          </View>
        ) : assignmentType === 'personal' ? (
          // Personal assignment: Start Training, plus Update for those who may change it
          <View style={styles.footerButtons}>
            {canEditPersonalAssignment && (
              <TouchableOpacity 
                style={[styles.actionButton, styles.secondaryButton]}
                onPress={() => setShowAssignmentModal(true)}
              >
                <Ionicons name="create-outline" size={20} color={Colors.text} />
                <Text style={styles.secondaryButtonText}>Update</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity 
              accessibilityRole="button"
              accessibilityLabel="Full steam ahead"
              style={[styles.actionButton, styles.primaryButton, canEditPersonalAssignment ? { flex: 2 } : { flex: 1 }, { backgroundColor: brandPrimary }]}
              onPress={() => navigation.navigate('ActiveTraining', { 
                planData: sessionPlanData, 
                assignmentId: currentAssignment?.assignmentId 
              })}
            >
              <Glyph name="full-ahead" size={20} color={Colors.onPrimary} />
              <Text style={styles.actionButtonText}>FULL STEAM AHEAD</Text>
            </TouchableOpacity>
          </View>
        ) : (
          // No assignment: Start Training + Create Assignment buttons
          <View style={styles.footerButtons}>
            <TouchableOpacity 
              style={[styles.actionButton, styles.secondaryButton]}
              onPress={() => setShowAssignmentModal(true)}
            >
              <Ionicons name="calendar-outline" size={20} color={Colors.text} />
              <Text style={styles.secondaryButtonText}>Add</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              accessibilityRole="button"
              accessibilityLabel="Full steam ahead"
              style={[styles.actionButton, styles.primaryButton, { flex: 2 }, { backgroundColor: brandPrimary }]}
              onPress={() => navigation.navigate('ActiveTraining', { planData: sessionPlanData, assignmentId: null })}
            >
              <Glyph name="full-ahead" size={20} color={Colors.onPrimary} />
              <Text style={styles.actionButtonText}>FULL STEAM AHEAD</Text>
            </TouchableOpacity>
          </View>
        )}
        
        {assignmentType && (
          <View style={styles.assignmentInfo}>
            <Ionicons 
              name={assignmentType === 'team' ? 'people' : 'person'} 
              size={14} 
              color={Colors.textSecondary} 
            />
            <Text style={styles.assignmentInfoText}>
              {assignmentType === 'team' ? 'HomeWork' : 'My plan'}
              {currentAssignment?.teamName && `\u00A0· ${currentAssignment.teamName}`}
            </Text>
          </View>
        )}
      </View>

      <AssignmentModal
        visible={showAssignmentModal}
        onClose={() => setShowAssignmentModal(false)}
        onSave={handleSaveAssignment}
        assignment={assignmentType === 'personal' ? currentAssignment : null}
        programName={planData.name}
        isEditing={assignmentType === 'personal'}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Layout.spacing.md,
    paddingVertical: Layout.spacing.sm,
    backgroundColor: Colors.background,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  backButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerContent: {
    flex: 1,
    marginHorizontal: Layout.spacing.md,
  },
  headerTitle: {
    ...Typography.display,
    fontSize: Layout.fontSize.lg,
    color: Colors.text,
    textAlign: 'center',
  },
  scheduledBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    gap: 4,
  },
  scheduledBadgeText: {
    ...labelFor(Layout.fontSize.xs),
    color: Colors.primary,
  },
  headerRight: {
    width: 40,
  },
  content: {
    flex: 1,
  },
  
  // Video Section
  videoContainer: {
    width: SCREEN_WIDTH,
    backgroundColor: Colors.surface,
    marginBottom: Layout.spacing.md,
    paddingVertical: Layout.spacing.md,
  },
  videoTitle: {
    ...labelFor(Layout.fontSize.lg),
    color: Colors.text,
    paddingHorizontal: Layout.spacing.lg,
    marginBottom: Layout.spacing.sm,
  },
  video: {
    width: SCREEN_WIDTH,
    height: VIDEO_HEIGHT,
    backgroundColor: Colors.background,
  },
  
  // Plan Info
  planInfo: {
    padding: Layout.spacing.lg,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  planHeader: {
    marginBottom: Layout.spacing.md,
  },
  planName: {
    ...Typography.display,
    fontSize: Layout.fontSize.xxl,
    color: Colors.text,
    marginBottom: Layout.spacing.sm,
  },
  planBadges: {
    flexDirection: 'row',
    gap: Layout.spacing.sm,
  },
  difficultyBadge: {
    backgroundColor: Colors.background,
    paddingHorizontal: Layout.spacing.md,
    paddingVertical: Layout.spacing.xs,
    borderRadius: Layout.borderRadius.md,
  },
  difficultyText: {
    ...labelFor(Layout.fontSize.sm),
    color: Colors.textSecondary,
    textTransform: 'capitalize',
  },
  categoryBadge: {
    paddingHorizontal: Layout.spacing.md,
    paddingVertical: Layout.spacing.xs,
    borderRadius: Layout.borderRadius.md,
    backgroundColor: Colors.background,
  },
  categoryText: {
    ...labelFor(Layout.fontSize.sm),
    color: Colors.primary,
    textTransform: 'capitalize',
  },
  planDescription: {
    ...Typography.body,
    fontSize: Layout.fontSize.md,
    color: Colors.textSecondary,
    lineHeight: 22,
    marginBottom: Layout.spacing.md,
  },
  planStats: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingTop: Layout.spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  statItem: {
    alignItems: 'center',
  },
  statValue: {
    ...Typography.display,
    fontSize: Layout.fontSize.xl,
    color: Colors.text,
    marginTop: Layout.spacing.xs,
  },
  statLabel: {
    ...labelFor(Layout.fontSize.xs),
    color: Colors.textSecondary,
    marginTop: 2,
  },
  xpLimitNote: {
    ...Typography.body,
    fontSize: Layout.fontSize.sm,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: Layout.spacing.sm,
  },
  statDivider: {
    width: 1,
    height: 40,
    backgroundColor: Colors.border,
  },
  
  // Tasks Section
  tasksSection: {
    padding: Layout.spacing.lg,
  },
  phaseHeader: {
    ...labelFor(Layout.fontSize.lg),
    color: Colors.primary,
    marginTop: Layout.spacing.sm,
    marginBottom: Layout.spacing.sm,
  },
  gameBadge: {
    alignSelf: 'flex-start',
    backgroundColor: Colors.background,
    paddingHorizontal: Layout.spacing.md,
    paddingVertical: Layout.spacing.xs,
    borderRadius: Layout.borderRadius.md,
    marginBottom: Layout.spacing.sm,
  },
  gameBadgeText: {
    ...labelFor(Layout.fontSize.sm),
    color: Colors.primary,
  },
  sectionTitle: {
    ...labelFor(Layout.fontSize.xl),
    color: Colors.text,
    marginBottom: Layout.spacing.md,
  },
  taskCard: {
    backgroundColor: Colors.card,
    borderRadius: Layout.borderRadius.lg,
    padding: Layout.spacing.md,
    marginBottom: Layout.spacing.md,
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  taskHeader: {
    flexDirection: 'row',
    marginBottom: Layout.spacing.sm,
  },
  taskNumberBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Layout.spacing.sm,
  },
  taskNumber: {
    ...Typography.display,
    fontSize: Layout.fontSize.md,
    color: Colors.onPrimary,
  },
  taskHeaderContent: {
    flex: 1,
  },
  taskName: {
    ...labelFor(Layout.fontSize.lg),
    color: Colors.text,
    marginBottom: 4,
  },
  taskDescription: {
    ...Typography.body,
    fontSize: Layout.fontSize.sm,
    color: Colors.textSecondary,
    lineHeight: 18,
  },
  taskMeta: {
    flexDirection: 'row',
    gap: Layout.spacing.md,
    marginBottom: Layout.spacing.sm,
  },
  taskMetaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  taskMetaText: {
    ...labelFor(Layout.fontSize.sm),
    color: Colors.textSecondary,
  },
  taskVideoButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.background,
    paddingVertical: Layout.spacing.sm,
    paddingHorizontal: Layout.spacing.md,
    borderRadius: Layout.borderRadius.md,
    marginBottom: Layout.spacing.sm,
  },
  taskVideoButtonText: {
    ...labelFor(Layout.fontSize.sm),
    color: Colors.text,
    marginLeft: 6,
  },
  
  // Collapsible Sections
  collapsibleSection: {
    marginTop: Layout.spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingTop: Layout.spacing.sm,
  },
  collapsibleHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Layout.spacing.xs,
  },
  collapsibleHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Layout.spacing.xs,
  },
  collapsibleTitle: {
    ...labelFor(Layout.fontSize.sm),
    color: Colors.text,
  },
  collapsibleContent: {
    paddingTop: Layout.spacing.sm,
    paddingLeft: Layout.spacing.md,
  },
  collapsibleText: {
    ...Typography.body,
    fontSize: Layout.fontSize.sm,
    color: Colors.textSecondary,
    lineHeight: 20,
  },
  
  // Footer
  footer: {
    padding: Layout.spacing.md,
    backgroundColor: Colors.background,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  footerButtons: {
    flexDirection: 'row',
    gap: Layout.spacing.sm,
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Layout.spacing.md,
    borderRadius: Layout.borderRadius.lg,
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  primaryButton: {
    backgroundColor: Colors.primary,
    shadowColor: Colors.primary,
    shadowOpacity: 0.3,
  },
  secondaryButton: {
    backgroundColor: Colors.card,
    borderWidth: 1.5,
    borderColor: Colors.border,
  },
  actionButtonText: {
    ...Typography.display,
    fontSize: Layout.fontSize.lg,
    color: Colors.onPrimary,
    marginLeft: 8,
  },
  secondaryButtonText: {
    ...labelFor(Layout.fontSize.md),
    color: Colors.text,
    marginLeft: 6,
  },
  assignmentInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Layout.spacing.sm,
    paddingTop: Layout.spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    gap: 6,
  },
  assignmentInfoText: {
    ...Typography.body,
    fontSize: Layout.fontSize.xs,
    color: Colors.textSecondary,
  },
  
  // Loading & Error States
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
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
    paddingHorizontal: Layout.spacing.lg,
  },
  errorText: {
    ...Typography.body,
    fontSize: Layout.fontSize.md,
    color: Colors.text,
    textAlign: 'center',
    marginTop: Layout.spacing.md,
    marginBottom: Layout.spacing.lg,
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
  
  bottomPadding: {
    height: Layout.spacing.xl,
  },
});

export default PlanDetailsScreen;
