import './setup';
import React from 'react';
import { render } from '@testing-library/react-native';
import { PlaceMapMarker } from '../components/features/PlaceMapMarker';

describe('PlaceMapMarker', () => {
  it('renders without crashing', () => {
    const { toJSON } = render(<PlaceMapMarker />);
    expect(toJSON()).toBeTruthy();
  });

  it('renders a teal circle container', () => {
    const { toJSON } = render(<PlaceMapMarker />);
    const tree = toJSON();
    // The outer View should have the teal background and 22x22 size
    expect(tree).toBeTruthy();
    const style = (tree as any).props.style;
    expect(style.backgroundColor).toBe('#14B8A6');
    expect(style.width).toBe(22);
    expect(style.height).toBe(22);
    expect(style.borderRadius).toBe(11);
  });

  it('renders the MapPin icon inside', () => {
    const { toJSON } = render(<PlaceMapMarker />);
    const tree = toJSON();
    // The container should have a child (the mocked MapPin icon)
    expect((tree as any).children).toBeTruthy();
    expect((tree as any).children.length).toBeGreaterThan(0);
  });
});
