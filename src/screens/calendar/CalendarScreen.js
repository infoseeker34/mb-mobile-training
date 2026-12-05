/**
 * Calendar Screen
 * 
 * Calendar view showing all training sessions and team events.
 */

import React, { useEffect, useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import Glyph from '../../components/common/Glyph';
import { useAuth } from '../../contexts/AuthContext';
import assignmentApi from '../../services/api/assignmentApi';
import Colors from '../../constants/Colors';
import Layout from '../../constants/Layout';
import Typography, { labelFor } from '../../constants/Typography';
import { useBrandColors } from '../../contexts/BrandThemeContext';
import { localToday, addDays, addMonths, daysBetween, formatDay, occurrenceDays } from '../../services/utils/assignmentDates';

// Expand an assignment into calendar events, one per day it falls on (see assignmentDates).
// An assignment with a missing or unreadable startDate gives no events.
export const expandRecurringAssignment = (assignment, today = localToday()) => {
  const completedDates = assignment.completedDates || [];
  const type = assignment.assignmentType === 'personal' ? 'training' : 'team';
  const recurring = !!assignment.isRecurring;
  const days = occurrenceDays(assignment, today);
  // Same for every day, and formatting it is the costly part, so do it once
  const time = days.length === 0 || assignment.isAllDay
    ? 'All Day'
    : new Date(assignment.startDate).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

  return days.map((dateString) => {
    // One-off: done on any day. The server sends status 'completed' (personal, or the team
    // projection) and/or this player's completion dates (also kept after a cancel).
    const isCompleted = recurring
      ? completedDates.includes(dateString)
      : assignment.status === 'completed' || completedDates.length > 0;

    return {
      id: `${assignment.assignmentId}-${dateString}`,
      assignmentId: assignment.assignmentId,
      date: dateString,
      type,
      title: assignment.programName || 'Training Plan',
      description: assignment.programDescription,
      time,
      duration: assignment.estimatedDuration || 30,
      teamId: assignment.teamId || null,
      teamName: assignment.teamName || null,
      status: assignment.status,
      isRecurring: recurring,
      isAllDay: assignment.isAllDay ?? true,
      ...(recurring ? { recurrenceFrequency: assignment.recurrenceFrequency } : {}),
      assignedBy: assignment.assignedByName,
      isCompleted,
    };
  });
};

// Item type colours: team (coach) items Firebox Orange, personal Steam Grey, events Smoke.
export const getEventStyle = (type) => {
  switch (type) {
    case 'training':
      return { iconName: 'barbell', color: Colors.textSecondary, label: 'My plan' };
    case 'team':
      return { iconName: 'people', glyph: 'homework', color: Colors.primary, label: 'HomeWork' };
    case 'event':
      return { iconName: 'calendar', color: Colors.border, label: 'Event' };
    default:
      return { iconName: 'bookmark', color: Colors.textSecondary, label: 'Event' };
  }
};

// How many day sections the list mounts at once (initial, per batch, and the window in screen heights)
const INITIAL_SECTIONS = 10;
const BATCH_SECTIONS = 10;
const WINDOW_SIZE = 5;
const EMPTY = [];
const keyExtractor = (dateString) => dateString;

const CalendarScreen = ({ navigation }) => {
  const { user } = useAuth();
  // Buttons and the active filter chip follow the active org's guarded brand primary.
  const { primary: brand } = useBrandColors();
  const activeChip = { backgroundColor: brand, borderColor: brand };
  const [selectedDate, setSelectedDate] = useState(null);
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState({
    eventTypes: [], // ['training', 'team', 'event']
    teams: [], // team IDs
    dateStart: 'today', // 'all', 'today', 'week', 'month'
  });
  const [assignments, setAssignments] = useState([]);
  const [events, setEvents] = useState([]);
  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  // Get current date info
  const today = new Date();
  const currentMonth = today.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  // Fetch assignments from API
  const fetchAssignments = async () => {
    console.log('CalendarScreen - fetchAssignments called');
    console.log('CalendarScreen - user object:', user);
    console.log('CalendarScreen - user.userId:', user?.userId);
    
    if (!user?.userId) {
      console.log('CalendarScreen - No userId found, skipping fetch');
      setLoading(false);
      return;
    }

    try {
      setError(null);
      console.log('CalendarScreen - Calling API with userId:', user.userId);
      // Fetch all assignments (scheduled, active) - exclude completed/cancelled via backend
      const fetchedAssignments = await assignmentApi.getUserAssignments(user.userId);
      console.log('CalendarScreen - Fetched assignments:', fetchedAssignments);
      
      setAssignments(fetchedAssignments);
      
      // Convert assignments to calendar events, expanding recurring assignments
      const calendarEvents = [];
      fetchedAssignments.forEach(assignment => {
        const expandedEvents = expandRecurringAssignment(assignment, localToday());
        calendarEvents.push(...expandedEvents);
      });
      
      // Sort events by date
      calendarEvents.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
      
      setEvents(calendarEvents);
      
      // Extract unique teams from assignments
      const uniqueTeams = {};
      fetchedAssignments.forEach(assignment => {
        if (assignment.teamId && assignment.teamName) {
          uniqueTeams[assignment.teamId] = {
            id: assignment.teamId,
            name: assignment.teamName,
          };
        }
      });
      setTeams(Object.values(uniqueTeams));
      
    } catch (err) {
      console.error('Error fetching assignments:', err);
      setError(err.message || "Couldn't load your schedule");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // Load assignments on mount and when user changes
  useEffect(() => {
    fetchAssignments();
  }, [user?.userId]);

  // Refresh when screen comes into focus (navigating back to Calendar tab)
  useFocusEffect(
    React.useCallback(() => {
      if (user?.userId) {
        fetchAssignments();
      }
    }, [user?.userId])
  );

  // Refresh handler
  const handleRefresh = () => {
    setRefreshing(true);
    fetchAssignments();
  };

  // Apply filters to events. A cancelled assignment's events go unless the player did them.
  const todayDay = localToday(today);
  // Filtering and grouping run only when the events, the filters or the local day change, not on
  // every render (such as opening the filter panel). The date bounds are worked out once per pass.
  const { eventsByDate, sortedDates } = useMemo(() => {
    const minDate = filters.dateStart === 'today' ? todayDay
      : filters.dateStart === 'week' ? addDays(todayDay, 7)
      : filters.dateStart === 'month' ? addMonths(todayDay, 1)
      : null;
    const byDate = {};
    events.forEach(event => {
      if (event.status === 'cancelled' && !event.isCompleted) return;
      if (filters.eventTypes.length > 0 && !filters.eventTypes.includes(event.type)) return;
      if (filters.teams.length > 0 && (!event.teamId || !filters.teams.includes(event.teamId))) return;
      // Show events from the selected day forward. Event dates and the bound are 'YYYY-MM-DD' strings.
      if (minDate !== null && event.date < minDate) return;
      (byDate[event.date] || (byDate[event.date] = [])).push(event);
    });
    return { eventsByDate: byDate, sortedDates: Object.keys(byDate).sort() };
  }, [events, filters, todayDay]);

  // Toggle filter
  const toggleEventTypeFilter = (type) => {
    setFilters(prev => ({
      ...prev,
      eventTypes: prev.eventTypes.includes(type)
        ? prev.eventTypes.filter(t => t !== type)
        : [...prev.eventTypes, type]
    }));
  };

  const toggleTeamFilter = (teamId) => {
    setFilters(prev => ({
      ...prev,
      teams: prev.teams.includes(teamId)
        ? prev.teams.filter(t => t !== teamId)
        : [...prev.teams, teamId]
    }));
  };

  const setDateStartFilter = (start) => {
    setFilters(prev => ({ ...prev, dateStart: start }));
  };

  const clearFilters = () => {
    setFilters({
      eventTypes: [],
      teams: [],
      dateStart: 'today',
    });
  };

  const hasActiveFilters = filters.eventTypes.length > 0 || filters.teams.length > 0 || filters.dateStart !== 'today';

  // Format date for display
  const formatDate = (dateString) => {
    const diff = daysBetween(todayDay, dateString);
    if (diff === 0) return 'Today';
    if (diff === 1) return 'Tomorrow';
    return formatDay(dateString);
  };

  // Check if date is today
  const isToday = (dateString) => dateString === todayDay;

  const renderFilterPanel = () => {
    if (!showFilters) return null;

    return (
      <View style={styles.filterPanel}>
        {/* Event Type Filters */}
        <View style={styles.filterSection}>
          <Text style={styles.filterSectionTitle}>Event Type</Text>
          <View style={styles.filterChips}>
            <TouchableOpacity
              style={[styles.filterChip, filters.eventTypes.includes('training') && styles.filterChipActive, filters.eventTypes.includes('training') && activeChip]}
              onPress={() => toggleEventTypeFilter('training')}
            >
              <Ionicons 
                name="barbell" 
                size={16} 
                color={filters.eventTypes.includes('training') ? Colors.onPrimary : Colors.text} 
                style={{ marginRight: 4 }}
              />
              <Text style={[styles.filterChipText, filters.eventTypes.includes('training') && styles.filterChipTextActive]}>
                My plan
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.filterChip, filters.eventTypes.includes('team') && styles.filterChipActive, filters.eventTypes.includes('team') && activeChip]}
              onPress={() => toggleEventTypeFilter('team')}
            >
              <Ionicons 
                name="people" 
                size={16} 
                color={filters.eventTypes.includes('team') ? Colors.onPrimary : Colors.text} 
                style={{ marginRight: 4 }}
              />
              <Text style={[styles.filterChipText, filters.eventTypes.includes('team') && styles.filterChipTextActive]}>
                HomeWork
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Team Filters */}
        <View style={styles.filterSection}>
          <Text style={styles.filterSectionTitle}>Team</Text>
          <View style={styles.filterChips}>
            {teams.length === 0 ? (
              <Text style={styles.noTeamsText}>No HomeWork</Text>
            ) : (
              teams.map(team => (
              <TouchableOpacity
                key={team.id}
                style={[styles.filterChip, filters.teams.includes(team.id) && styles.filterChipActive, filters.teams.includes(team.id) && activeChip]}
                onPress={() => toggleTeamFilter(team.id)}
              >
                <Text style={[styles.filterChipText, filters.teams.includes(team.id) && styles.filterChipTextActive]}>
                  {team.name}
                </Text>
              </TouchableOpacity>
              ))
            )}
          </View>
        </View>

        {/* Date Start Filters */}
        <View style={styles.filterSection}>
          <Text style={styles.filterSectionTitle}>Date Start</Text>
          <View style={styles.filterChips}>
            <TouchableOpacity
              style={[styles.filterChip, filters.dateStart === 'all' && styles.filterChipActive, filters.dateStart === 'all' && activeChip]}
              onPress={() => setDateStartFilter('all')}
            >
              <Text style={[styles.filterChipText, filters.dateStart === 'all' && styles.filterChipTextActive]}>
                All
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.filterChip, filters.dateStart === 'today' && styles.filterChipActive, filters.dateStart === 'today' && activeChip]}
              onPress={() => setDateStartFilter('today')}
            >
              <Text style={[styles.filterChipText, filters.dateStart === 'today' && styles.filterChipTextActive]}>
                Today
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.filterChip, filters.dateStart === 'week' && styles.filterChipActive, filters.dateStart === 'week' && activeChip]}
              onPress={() => setDateStartFilter('week')}
            >
              <Text style={[styles.filterChipText, filters.dateStart === 'week' && styles.filterChipTextActive]}>
                Next Week
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.filterChip, filters.dateStart === 'month' && styles.filterChipActive, filters.dateStart === 'month' && activeChip]}
              onPress={() => setDateStartFilter('month')}
            >
              <Text style={[styles.filterChipText, filters.dateStart === 'month' && styles.filterChipTextActive]}>
                Next Month
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Clear Filters */}
        {hasActiveFilters && (
          <TouchableOpacity style={[styles.clearFiltersButton, { backgroundColor: brand }]} onPress={clearFilters}>
            <Text style={styles.clearFiltersText}>Clear All Filters</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  const renderEvent = (event) => {
    const style = getEventStyle(event.type);
    const team = event.teamName ? { name: event.teamName } : null;
    
    return (
      <TouchableOpacity
        key={event.id}
        style={[
          styles.eventCard,
          event.isCompleted && styles.eventCardCompleted
        ]}
        onPress={() => {
          // Find the original assignment to get the programId
          const assignment = assignments.find(a => a.assignmentId === event.assignmentId);
          navigation.navigate('PlanDetails', {
            assignmentId: event.assignmentId,
            programId: assignment?.programId || event.assignmentId,
            programName: event.title,
            date: event.date,
          });
        }}
      >
        <View style={styles.eventIconContainer}>
          {style.glyph
            ? <Glyph name={style.glyph} size={20} color={style.color} />
            : <Ionicons name={style.iconName} size={20} color={style.color} />}
        </View>
        
        <View style={styles.eventContent}>
          <View style={styles.eventHeader}>
            <View style={styles.eventTitleRow}>
              <Text style={[styles.eventTitle, event.isCompleted && styles.eventTitleCompleted]}>
                {event.title}
              </Text>
              {event.isRecurring && (
                <Ionicons 
                  name="repeat" 
                  size={16} 
                  color={Colors.textSecondary} 
                  style={{ marginLeft: 6 }}
                />
              )}
              {event.isCompleted && (
                <Ionicons 
                  name="checkmark-circle" 
                  size={16} 
                  color={Colors.success} 
                  style={{ marginLeft: 6 }}
                />
              )}
            </View>
            <View style={styles.eventTypeBadge}>
              <Text style={[styles.eventTypeText, { color: style.color === Colors.border ? Colors.textSecondary : style.color }]}>
                {style.label}
              </Text>
            </View>
          </View>
          
          <View style={styles.eventMeta}>
            <View style={styles.eventMetaItem}>
              <Ionicons name="time-outline" size={14} color={Colors.textSecondary} />
              <Text style={styles.eventTime}> {event.time}</Text>
            </View>
            <View style={styles.eventMetaItem}>
              <Ionicons name="timer-outline" size={14} color={Colors.textSecondary} />
              <Text style={styles.eventDuration}> {event.duration} min</Text>
            </View>
            {team && (
              <View style={styles.eventMetaItem}>
                <Ionicons name="people-outline" size={14} color={Colors.textSecondary} />
                <Text style={styles.eventTeam}> {team.name}</Text>
              </View>
            )}
            {event.assignedBy && (
              <View style={styles.eventMetaItem}>
                <Ionicons name="person-outline" size={14} color={Colors.textSecondary} />
                <Text style={styles.eventAssignedBy}> by {event.assignedBy}</Text>
              </View>
            )}
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  const renderDateItem = ({ item: dateString }) => {
    const events = eventsByDate[dateString];
    const todayDate = isToday(dateString);

    return (
      <View style={styles.dateSection}>
        <View style={[styles.dateBadge, todayDate && styles.todayBadge]}>
          <Text style={[styles.dateText, todayDate && styles.todayText]}>
            {formatDate(dateString)}
          </Text>
          <Text style={[styles.eventCount, todayDate && styles.todayText]}>
            {events.length} {events.length === 1 ? 'event' : 'events'}
          </Text>
        </View>
        
        {events.map(renderEvent)}
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.headerBand}>
        <View style={styles.header}>
          <View style={styles.headerTop}>
            <View>
              <Text style={styles.headerTitle}>Calendar</Text>
              <Text style={styles.headerSubtitle}>{currentMonth}</Text>
            </View>
            <View style={styles.headerButtons}>
              <TouchableOpacity
                style={styles.headerIconButton}
                onPress={handleRefresh}
                disabled={refreshing}
              >
                <Ionicons
                  name="refresh"
                  size={20}
                  color={refreshing ? Colors.disabled : Colors.text}
                />
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.headerFilterButton, hasActiveFilters && styles.headerFilterButtonActive]}
                onPress={() => setShowFilters(!showFilters)}
              >
                <Ionicons
                  name={showFilters ? 'close' : 'filter'}
                  size={16}
                  color={Colors.text}
                  style={{ marginRight: 6 }}
                />
                <Text style={styles.headerFilterButtonText}>Filter</Text>
                {hasActiveFilters && (
                  <View style={styles.filterBadge}>
                    <Text style={styles.filterBadgeText}>
                      {filters.eventTypes.length + filters.teams.length + (filters.dateStart !== 'today' ? 1 : 0)}
                    </Text>
                  </View>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </View>

      {renderFilterPanel()}

      {/* A daily assignment can run for decades, so only the day sections near the screen are mounted */}
      <FlatList
        style={styles.content}
        data={loading || error ? EMPTY : sortedDates}
        keyExtractor={keyExtractor}
        renderItem={renderDateItem}
        initialNumToRender={INITIAL_SECTIONS}
        maxToRenderPerBatch={BATCH_SECTIONS}
        windowSize={WINDOW_SIZE}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={Colors.primary}
            colors={[Colors.primary]}
          />
        }
        ListEmptyComponent={
          loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={Colors.primary} />
              <Text style={styles.loadingText}>Loading your schedule...</Text>
            </View>
          ) : error ? (
            <View style={styles.errorContainer}>
              <Ionicons name="alert-circle" size={48} color={Colors.error} />
              <Text style={styles.errorText}>{error}</Text>
              <TouchableOpacity style={[styles.retryButton, { backgroundColor: brand }]} onPress={handleRefresh}>
                <Text style={styles.retryButtonText}>Retry</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.emptyState}>
              <Ionicons name="calendar-outline" size={64} color={Colors.textSecondary} />
              <Text style={styles.emptyStateText}>No HomeWork yet</Text>
              <Text style={styles.emptyStateSubtext}>
                {hasActiveFilters ? 'Try adjusting your filters' : 'Your coach will add some soon'}
              </Text>
            </View>
          )
        }
        ListFooterComponent={<View style={styles.bottomPadding} />}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  headerBand: {
    backgroundColor: Colors.background,
    paddingTop: 60,
    paddingBottom: Layout.spacing.md,
  },
  header: {
    paddingHorizontal: Layout.spacing.lg,
    paddingTop: 0,
    paddingBottom: Layout.spacing.md,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  headerTitle: {
    ...Typography.display,
    fontSize: Layout.fontSize.xxxl,
    color: Colors.text,
  },
  headerSubtitle: {
    ...Typography.body,
    fontSize: Layout.fontSize.md,
    color: Colors.text,
    marginTop: Layout.spacing.xs,
  },
  
  // Header Buttons
  headerButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Layout.spacing.sm,
  },
  headerIconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.card,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  headerFilterButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.card,
    paddingHorizontal: Layout.spacing.md,
    paddingVertical: Layout.spacing.sm,
    borderRadius: Layout.borderRadius.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  headerFilterButtonActive: {
    borderColor: Colors.primary,
  },
  headerFilterButtonText: {
    ...labelFor(Layout.fontSize.sm),
    color: Colors.text,
  },
  filterBadge: {
    backgroundColor: Colors.primary,
    borderRadius: 10,
    width: 20,
    height: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: Layout.spacing.xs,
  },
  filterBadgeText: {
    ...labelFor(Layout.fontSize.xs),
    color: Colors.onPrimary,
  },
  
  // Filter Panel
  filterPanel: {
    backgroundColor: Colors.surface,
    marginHorizontal: Layout.spacing.lg,
    marginBottom: Layout.spacing.md,
    padding: Layout.spacing.md,
    borderRadius: Layout.borderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  filterSection: {
    marginBottom: Layout.spacing.md,
  },
  filterSectionTitle: {
    ...labelFor(Layout.fontSize.sm),
    color: Colors.textSecondary,
    marginBottom: Layout.spacing.sm,
  },
  filterChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Layout.spacing.sm,
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Layout.spacing.md,
    paddingVertical: Layout.spacing.sm,
    borderRadius: Layout.borderRadius.md,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  filterChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  filterChipText: {
    ...labelFor(Layout.fontSize.sm),
    color: Colors.text,
  },
  filterChipTextActive: {
    color: Colors.onPrimary,
  },
  clearFiltersButton: {
    backgroundColor: Colors.primary,
    paddingVertical: Layout.spacing.sm,
    borderRadius: Layout.borderRadius.md,
    alignItems: 'center',
    marginTop: Layout.spacing.xs,
  },
  clearFiltersText: {
    ...labelFor(Layout.fontSize.sm),
    color: Colors.onPrimary,
  },
  noTeamsText: {
    ...Typography.body,
    fontSize: Layout.fontSize.sm,
    color: Colors.textSecondary,
    fontStyle: 'italic',
  },
  
  // Loading State
  loadingContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Layout.spacing.xxxl,
  },
  loadingText: {
    ...Typography.body,
    fontSize: Layout.fontSize.md,
    color: Colors.textSecondary,
    marginTop: Layout.spacing.md,
  },
  
  // Error State
  errorContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Layout.spacing.xxxl,
    paddingHorizontal: Layout.spacing.lg,
  },
  errorText: {
    ...Typography.body,
    fontSize: Layout.fontSize.md,
    color: Colors.error,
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
  
  // Empty State
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Layout.spacing.xxxl,
  },
  emptyStateIcon: {
    fontSize: 48,
    marginBottom: Layout.spacing.md,
  },
  emptyStateText: {
    ...labelFor(Layout.fontSize.lg),
    color: Colors.textSecondary,
    marginBottom: Layout.spacing.xs,
  },
  emptyStateSubtext: {
    ...Typography.body,
    fontSize: Layout.fontSize.sm,
    color: Colors.textSecondary,
  },
  
  content: {
    flex: 1,
  },
  
  // Date Section
  dateSection: {
    marginBottom: Layout.spacing.lg,
  },
  dateBadge: {
    backgroundColor: Colors.surface,
    marginHorizontal: Layout.spacing.lg,
    paddingHorizontal: Layout.spacing.md,
    paddingVertical: Layout.spacing.sm,
    borderRadius: Layout.borderRadius.md,
    marginBottom: Layout.spacing.md,
  },
  todayBadge: {
    backgroundColor: Colors.primary,
  },
  dateText: {
    ...labelFor(Layout.fontSize.lg),
    color: Colors.text,
  },
  todayText: {
    color: Colors.onPrimary,
  },
  eventCount: {
    ...Typography.body,
    fontSize: Layout.fontSize.xs,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  
  // Event Card
  eventCard: {
    flexDirection: 'row',
    backgroundColor: Colors.card,
    marginHorizontal: Layout.spacing.lg,
    marginBottom: Layout.spacing.sm,
    padding: Layout.spacing.md,
    borderRadius: Layout.borderRadius.lg,
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 1,
  },
  eventIconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.background,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Layout.spacing.md,
  },
  eventIcon: {
    fontSize: 20,
  },
  eventContent: {
    flex: 1,
  },
  eventHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: Layout.spacing.xs,
  },
  eventTitleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: Layout.spacing.sm,
  },
  eventTitle: {
    ...labelFor(Layout.fontSize.md),
    color: Colors.text,
  },
  eventTitleCompleted: {
    textDecorationLine: 'line-through',
    color: Colors.textSecondary,
  },
  // No opacity fade: it drops Steam Grey on Iron below 4.5:1. The strike-through, grey title and check mark say done.
  eventCardCompleted: {
    backgroundColor: Colors.surface,
  },
  eventTypeBadge: {
    backgroundColor: Colors.background,
    paddingHorizontal: Layout.spacing.sm,
    paddingVertical: 4,
    borderRadius: Layout.borderRadius.sm,
  },
  eventTypeText: {
    ...labelFor(Layout.fontSize.xs),
  },
  eventMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: Layout.spacing.sm,
  },
  eventMetaItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  eventTime: {
    ...Typography.body,
    fontSize: Layout.fontSize.sm,
    color: Colors.textSecondary,
  },
  eventDuration: {
    ...Typography.body,
    fontSize: Layout.fontSize.sm,
    color: Colors.textSecondary,
  },
  eventTeam: {
    ...Typography.body,
    fontSize: Layout.fontSize.sm,
    color: Colors.textSecondary,
  },
  eventAssignedBy: {
    ...Typography.body,
    fontSize: Layout.fontSize.sm,
    color: Colors.textSecondary,
  },
  
  bottomPadding: {
    height: Layout.spacing.xl,
  },
});

export default CalendarScreen;
