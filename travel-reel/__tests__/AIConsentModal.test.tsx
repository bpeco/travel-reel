import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { AIConsentModal } from '../components/features/AIConsentModal';

// Mock Linking
jest.mock('react-native/Libraries/Linking/Linking', () => ({
  openURL: jest.fn(),
}));

describe('AIConsentModal', () => {
  const defaultProps = {
    visible: true,
    onAccept: jest.fn(),
    onDecline: jest.fn(),
    loading: false,
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders when visible', () => {
    const { getByText } = render(<AIConsentModal {...defaultProps} />);

    expect(getByText('AI Data Sharing')).toBeTruthy();
    expect(getByText('Your permission is required')).toBeTruthy();
  });

  it('names each AI provider and the data it receives', () => {
    const { getByText } = render(<AIConsentModal {...defaultProps} />);

    expect(getByText(/OpenAI.*reel audio/)).toBeTruthy();
    expect(getByText(/Anthropic \(Claude\).*transcripts, captions, and video images/)).toBeTruthy();
    expect(getByText(/Anthropic \(Claude\).*Scout AI messages/)).toBeTruthy();
  });

  it('says what is not sent and where to turn it off', () => {
    const { getByText } = render(<AIConsentModal {...defaultProps} />);

    expect(getByText(/never send them your email or name/)).toBeTruthy();
    expect(getByText(/turn this off anytime in your Profile/)).toBeTruthy();
  });

  it('calls onAccept when I Agree is pressed', () => {
    const { getByText } = render(<AIConsentModal {...defaultProps} />);

    fireEvent.press(getByText('I Agree'));
    expect(defaultProps.onAccept).toHaveBeenCalledTimes(1);
  });

  it('calls onDecline when Not Now is pressed', () => {
    const { getByText } = render(<AIConsentModal {...defaultProps} />);

    fireEvent.press(getByText('Not Now'));
    expect(defaultProps.onDecline).toHaveBeenCalledTimes(1);
  });

  it('shows loading indicator when loading', () => {
    const { queryByText } = render(
      <AIConsentModal {...defaultProps} loading={true} />
    );

    // "I Agree" text should not be visible when loading (replaced by ActivityIndicator)
    expect(queryByText('I Agree')).toBeNull();
  });

  it('does not render content when not visible', () => {
    const { queryByText } = render(
      <AIConsentModal {...defaultProps} visible={false} />
    );

    // Modal with visible=false should not render content in test env
    // (Modal behavior varies in test, but the component respects the prop)
    expect(queryByText('AI Data Sharing')).toBeNull();
  });
});
