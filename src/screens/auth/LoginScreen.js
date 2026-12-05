/**
 * Login Screen
 * 
 * OAuth login with Cognito hosted UI.
 */

import React from 'react';
import { View, Text, StyleSheet, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../contexts/AuthContext';
import Button from '../../components/common/Button';
import Colors from '../../constants/Colors';
import Layout from '../../constants/Layout';
import Typography, { labelFor } from '../../constants/Typography';

const LoginScreen = ({ navigation }) => {
  const { login, isLoading } = useAuth();

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        {/* Logo/Brand Section */}
        <View style={styles.brandSection}>
          <Image
            source={require('../../../assets/brand/mascot.png')}
            style={styles.logo}
            resizeMode="contain"
            accessibilityLabel="Full Steam"
          />
          <Text style={styles.title}>Full Steam</Text>
          <Text style={styles.subtitle}>
            Level up!
          </Text>
        </View>

        {/* Login Button */}
        <View style={styles.buttonSection}>
          <Button
            title="Login to Full Steam"
            onPress={login}
            loading={isLoading}
            size="lg"
            style={styles.loginButton}
          />
          <Text style={styles.helpText}>
            Use your Full Steam account to sign in
          </Text>
          <Button
            title="Create an Account"
            onPress={() => navigation.navigate('SignUp')}
            variant="outline"
            size="lg"
            style={styles.signUpButton}
          />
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
  content: {
    flex: 1,
    paddingHorizontal: Layout.spacing.xl,
    justifyContent: 'space-between',
    paddingVertical: Layout.spacing.xxl,
  },
  
  // Brand Section
  brandSection: {
    alignItems: 'center',
    marginTop: Layout.spacing.xxl,
  },
  logo: {
    width: 94,
    height: 120,
    marginBottom: Layout.spacing.lg,
  },
  title: {
    ...Typography.display,
    fontSize: Layout.fontSize.xxxl,
    color: Colors.text,
    marginBottom: Layout.spacing.sm,
    textAlign: 'center',
  },
  subtitle: {
    ...Typography.body,
    fontSize: Layout.fontSize.md,
    color: Colors.textSecondary,
    textAlign: 'center',
    paddingHorizontal: Layout.spacing.lg,
  },
  
  // Button Section
  buttonSection: {
    alignItems: 'center',
  },
  loginButton: {
    width: '100%',
    marginBottom: Layout.spacing.md,
  },
  signUpButton: {
    width: '100%',
    marginTop: Layout.spacing.md,
  },
  helpText: {
    ...Typography.body,
    fontSize: Layout.fontSize.sm,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
});

export default LoginScreen;
