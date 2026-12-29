import {useEffect, useRef, useCallback} from 'react';
import {Linking} from 'react-native';
import {navigationRef} from './navigationService';
import useUserStore, {waitForUserStoreHydration} from '@stores/userStore';
import {promptLoginRequired} from '@utils/auth/requireLogin';
import {resolveNotificationLink} from '@utils/notificationLink';

const DeeplinkHandler = () => {
  const accessToken = useUserStore(state => state.accessToken);
  const userRole = useUserStore(state => state.userRole);
  const promptingRef = useRef(false); // 중복 알림/네비게이션 가드
  const pendingTargetRef = useRef(null);

  const wait = useCallback(ms => new Promise(resolve => setTimeout(resolve, ms)), []);
  const waitForNavigationReady = useCallback(async () => {
    let tries = 0;

    while (!navigationRef.isReady() && tries < 100) {
      await wait(30);
      tries += 1;
    }

    return navigationRef.isReady();
  }, [wait]);

  const shouldRequireLogin = target => target?.kind === 'screen';

  const promptLogin = useCallback(
    (message = '서비스 이용을 위해 로그인 해주세요.') => {
      if (promptingRef.current) {
        return;
      }

      promptingRef.current = true;
      promptLoginRequired({
        message,
        onConfirm: () => {
          promptingRef.current = false;
        },
        onCancel: () => {
          promptingRef.current = false;
          pendingTargetRef.current = null;
        },
      });
    },
    [],
  );

  const parseDeeplink = url => {
    const normalized = String(url || '').trim();
    const withoutScheme = normalized.replace(
      /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//,
      '',
    );
    const [pathPart = ''] = withoutScheme.split('?');
    const rawPath = pathPart.replace(/^\/+|\/+$/g, '');
    const parts = rawPath ? rawPath.split('/').filter(Boolean) : [];

    return {
      parts,
    };
  };

  const handleUrl = useCallback(
    async url => {
      console.log('딥링크 URL 받음:', url);

      try {
        await waitForUserStoreHydration();
        const navReady = await waitForNavigationReady();
        if (!navReady) {
          console.warn('네비게이션 준비 전이라 딥링크 이동을 건너뜀', url);
          return;
        }

        const {parts} = parseDeeplink(url);
        const target = resolveNotificationLink(url);

        const currentUser = useUserStore.getState();
        if (
          shouldRequireLogin(target) &&
          (!currentUser.accessToken || currentUser.userRole !== 'HOST')
        ) {
          pendingTargetRef.current = target;
          promptLogin('서비스 이용을 위해 호스트 계정으로 로그인 해주세요.');
          return;
        }

        if (target.kind === 'screen') {
          navigationRef.navigate(target.value, target.params);
          return;
        }

        if (target.kind === 'invalid' && parts.length > 0) {
          console.warn('지원하지 않는 딥링크를 건너뜀', url);
        }

      } catch (e) {
        console.warn('딥링크 파싱 실패', e);
      }
    },
    [accessToken, promptLogin, userRole, waitForNavigationReady],
  );

  useEffect(() => {
    const pendingTarget = pendingTargetRef.current;
    if (
      !pendingTarget ||
      !accessToken ||
      userRole !== 'HOST' ||
      !navigationRef.isReady()
    ) {
      return;
    }

    pendingTargetRef.current = null;
    navigationRef.navigate(pendingTarget.value, pendingTarget.params);
  }, [accessToken, userRole]);

  useEffect(() => {
    const checkInitialUrl = async () => {
      const initialUrl = await Linking.getInitialURL();
      if (initialUrl) {
        await handleUrl(initialUrl);
      }
    };

    checkInitialUrl();

    const subscription = Linking.addEventListener('url', ({url}) => {
      handleUrl(url);
    });

    return () => {
      subscription.remove();
    };
  }, [handleUrl]);

  // 화면에 아무것도 렌더링 안 함
  return null;
};

export default DeeplinkHandler;
