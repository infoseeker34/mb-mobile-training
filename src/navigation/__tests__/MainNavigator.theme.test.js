import React from 'react';
import { StyleSheet } from 'react-native';
import { render, screen, act } from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import MainNavigator from '../MainNavigator';
import Colors from '../../constants/Colors';

let mockBrand = { primary: '#E46617' };
jest.mock('../../contexts/BrandThemeContext', () => ({ useBrandColors: () => mockBrand }));
jest.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ user: {} }) }));
jest.mock('../../services/api/messageApi', () => ({ messageApi: { getConversations: jest.fn().mockResolvedValue({ status: 'success', data: { conversations: [] } }) } }));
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

describe('Tab bar theme', () => {
  const mount = async () => {
    render(<NavigationContainer><MainNavigator /></NavigationContainer>);
    await act(async () => {});
  };

  it('AC-3: the tab bar is Iron, inactive Steam Grey, active Firebox Orange', async () => {
    mockBrand = { primary: '#E46617' };
    await mount();
    let bar = screen.getByText('Home');
    while (bar && [undefined, 'transparent'].includes(flat(bar.props.style).backgroundColor)) bar = bar.parent;
    expect(flat(bar.props.style).backgroundColor).toBe(Colors.card);
    const label = (name) => flat(screen.getByText(name).props.style).color;
    expect(label('Home')).toBe('#E46617');
    expect(label('Training')).toBe(Colors.textSecondary);
  });

  it('AC-8: an org colour that passes the guard tints the active tab', async () => {
    mockBrand = { primary: '#ffcc00' };
    await mount();
    expect(flat(screen.getByText('Home').props.style).color).toBe('#ffcc00');
  });
});
