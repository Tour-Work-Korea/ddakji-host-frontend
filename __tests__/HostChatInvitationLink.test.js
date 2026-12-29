import React from 'react';
import Renderer, {act} from 'react-test-renderer';
import {Pressable} from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import HostChatInvitationLink from '../src/screens/meet/HostChatInvitationLink';
import {createPartyChatInvitationLink} from '@utils/api/hostMeetApi';

jest.mock('@react-native-clipboard/clipboard', () => ({setString: jest.fn()}));
jest.mock('@utils/api/hostMeetApi', () => ({createPartyChatInvitationLink: jest.fn()}));
jest.mock('@assets/images/share_black.svg', () => () => null);

test('copies a round-specific invite with the issued token in the URL fragment', async () => {
  const token = 'a'.repeat(43);
  createPartyChatInvitationLink.mockResolvedValue({data: {token}});
  let screen;
  await act(async () => {
    screen = Renderer.create(<HostChatInvitationLink partyId={321} />);
  });
  await act(async () => screen.root.findByType(Pressable).props.onPress());
  expect(createPartyChatInvitationLink).toHaveBeenCalledWith(321);
  expect(Clipboard.setString).toHaveBeenCalledWith(
    expect.stringMatching(new RegExp(`^https://(?:app-dev\\.ddakji\\.kr|ddakji\\.kr)/contents/chat/invite/321#token=${token}$`)),
  );
  await act(async () => screen.unmount());
});
