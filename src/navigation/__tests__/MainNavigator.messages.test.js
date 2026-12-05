import React from 'react';
import fs from 'fs';
import path from 'path';
import { StyleSheet } from 'react-native';
import { render, screen, act } from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import MainNavigator from '../MainNavigator';
import { messageApi } from '../../services/api/messageApi';
import Colors from '../../constants/Colors';
import { FONT_FAMILY } from '../../constants/Typography';
import { up } from '../../testUtils/themeCheck';

let mockBrand = { primary: '#ff00aa' };
jest.mock('../../contexts/BrandThemeContext', () => ({ useBrandColors: () => mockBrand }));
jest.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ user: {} }) }));
jest.mock('../../services/api/messageApi', () => ({ messageApi: { getConversations: jest.fn() } }));
jest.mock('../../screens/home/HomeScreen', () => () => null);
jest.mock('../../screens/training/TrainingScreen', () => () => null);
jest.mock('../../screens/calendar/CalendarScreen', () => () => null);
jest.mock('../../screens/training/PlanDetailsScreen', () => () => null);
jest.mock('../../screens/training/ActiveTrainingScreen', () => () => null);
jest.mock('../../screens/messages/MessagesScreen', () => () => null);
jest.mock('../../screens/messages/ConversationListScreen', () => () => null);
jest.mock('../../screens/messages/ThreadDetailScreen', () => () => null);
jest.mock('../../screens/messages/ComposeMessageScreen', () => () => null);
jest.mock('../../screens/messages/InvitationsScreen', () => () => null);

const flat = (s) => StyleSheet.flatten(s) || {};

describe('Messages tab', () => {
  it('AC-5: the unread tab badge is Firebox Orange with Coal Black Label text, even when the org has a colour', async () => {
    messageApi.getConversations.mockResolvedValue({ status: 'success', data: { conversations: [{ unread_count: 2 }, { unread_count: 3 }] } });
    render(<NavigationContainer><MainNavigator /></NavigationContainer>);
    await act(async () => {});
    const counts = screen.getAllByText('5');
    expect(counts.length).toBeGreaterThan(0);
    counts.forEach((count) => {
      expect(flat(count.props.style).color).toBe(Colors.palette.coalBlack);
      expect(flat(count.props.style).fontFamily).toBe(FONT_FAMILY.label);
      expect(up(count, 'backgroundColor')).toBe(Colors.palette.fireboxOrange);
    });
  });

  it('the unrouted mock MessagesScreen is no longer imported by the navigator', () => {
    expect(fs.readFileSync(path.join(__dirname, '../MainNavigator.js'), 'utf8')).not.toMatch(/messages\/MessagesScreen'/);
  });
});
