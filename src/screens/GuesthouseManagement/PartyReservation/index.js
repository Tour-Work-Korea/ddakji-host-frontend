import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  Modal,
  ScrollView,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';

import {useFocusEffect} from '@react-navigation/native';
import {COLORS} from '@constants/colors';
import {FONTS} from '@constants/fonts';
import hostMeetApi from '@utils/api/hostMeetApi';
import {getManageablePartyTemplates, isEndedDateEvent} from '@utils/partyEvent';
import CheckIcon from '@assets/images/check_orange.svg';
import ChevronRightIcon from '@assets/images/chevron_right_orange.svg';
import ReservationCheck from './ReservationCheck';
import Settings from './Settings';
import PartyReviewList from './PartyReviewList';
import styles from './PartyReservation.styles';

const REVIEW_CHIP = '리뷰 관리';
const chips = ['신청 관리', '설정', REVIEW_CHIP];
const DAY_LABELS = ['일', '월', '화', '수', '목', '금', '토'];

const formatPartyDate = value => {
  const [year, month, day] = String(value).split('-').map(Number);
  const date = new Date(year, (month || 1) - 1, day || 1);
  return `${String(month).padStart(2, '0')}/${String(day).padStart(2, '0')} (${
    DAY_LABELS[date.getDay()]
  })`;
};

const getApplicationTypeLabel = value =>
  value === 'ADVANCE' ? '사전 신청' : '당일 신청';

const EventBadge = ({template}) =>
  template?.scheduleType === 'DATE_EVENT' ? (
    <View style={styles.eventBadgeRow}>
      <View style={styles.dateEventBadge}>
        <Text style={[FONTS.fs_12_semibold, styles.dateEventBadgeText]}>
          이벤트
        </Text>
      </View>
      {isEndedDateEvent(template) ? (
        <View style={[styles.dateEventBadge, styles.endedBadge]}>
          <Text style={[FONTS.fs_12_semibold, styles.endedBadgeText]}>
            종료
          </Text>
        </View>
      ) : null}
    </View>
  ) : null;

const getPartyStatusLabel = value => {
  switch (value) {
    case 'RECRUIT_BEFORE':
      return '모집 전';
    case 'RECRUIT':
      return '모집 중';
    case 'RECRUIT_BLOCK':
    case 'RECRUIT_END':
      return '신청 마감';
    case 'CANCELLED':
    case 'CANCELED':
      return '취소';
    case 'PARTY_END':
      return '종료';
    case 'CLOSED':
    case 'FINISHED':
      return '마감';
    default:
      return value || '-';
  }
};

const PartyReservation = ({
  guesthouseId,
  initialChip,
  initialTemplateId,
  initialPartyId,
  initialReservationId,
}) => {
  const opensReviewTab = initialChip === REVIEW_CHIP;
  const [activeChip, setActiveChip] = useState(opensReviewTab ? REVIEW_CHIP : chips[0]);
  const [partyTemplates, setPartyTemplates] = useState([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState(null);
  const [reviewTemplates, setReviewTemplates] = useState([]);
  const [reviewTemplateId, setReviewTemplateId] = useState(null);
  const [isTemplateLoading, setIsTemplateLoading] = useState(true);
  const [isPartySelectorOpen, setIsPartySelectorOpen] = useState(false);
  const [applicationType, setApplicationType] = useState(null);
  const [dailyParties, setDailyParties] = useState([]);
  const [selectedPartyId, setSelectedPartyId] = useState(null);
  const [isDailyPartyLoading, setIsDailyPartyLoading] = useState(false);
  const resolvedNotificationPartyRef = useRef(null);
  const dateSelectorScrollRef = useRef(null);

  useEffect(() => {
    let isMounted = true;

    const fetchPartyTemplates = async () => {
      setReviewTemplates([]);
      setReviewTemplateId(null);
      if (!guesthouseId) {
        setPartyTemplates([]);
        setSelectedTemplateId(null);
        setIsPartySelectorOpen(false);
        setIsTemplateLoading(false);
        return;
      }

      setIsTemplateLoading(true);
      setPartyTemplates([]);
      setSelectedTemplateId(null);
      setIsPartySelectorOpen(false);

      try {
        const response = await hostMeetApi.getMyParties();
        const rawTemplates = response?.data;
        const templates = (
          Array.isArray(rawTemplates)
            ? rawTemplates
            : rawTemplates?.content ?? []
        ).filter(
          template =>
            String(template?.guesthouseId) === String(guesthouseId) &&
            template?.templateId != null,
        );
        const resolvedTemplates = await Promise.all(
          templates.map(async template => {
            const applyOpen =
              template?.isApplyOpen ?? template?.isApply;
            if (typeof applyOpen === 'boolean') {
              return template;
            }

            try {
              const detailResponse =
                await hostMeetApi.getPartyTemplateDetail(
                  template.templateId,
                );
              return {...template, ...(detailResponse?.data ?? {})};
            } catch (error) {
              return template;
            }
          }),
        );

        if (!isMounted) {
          return;
        }

        const manageableTemplates = getManageablePartyTemplates(resolvedTemplates);

        setPartyTemplates(manageableTemplates);
        setReviewTemplates(resolvedTemplates);
        if (opensReviewTab) {
          const notifiedTemplate = resolvedTemplates.find(
            template => String(template.templateId) === String(initialTemplateId),
          );
          setReviewTemplateId(notifiedTemplate?.templateId ?? null);
        }
        setSelectedTemplateId(prev => {
          const notifiedTemplateExists = manageableTemplates.some(
            template =>
              String(template.templateId) === String(initialTemplateId),
          );
          if (notifiedTemplateExists) {
            return initialTemplateId;
          }

          const previousExists = manageableTemplates.some(
            template => String(template.templateId) === String(prev),
          );
          if (previousExists) {
            return prev;
          }

          return manageableTemplates[0]?.templateId ?? null;
        });
      } catch (error) {
        if (isMounted) {
          setPartyTemplates([]);
          setSelectedTemplateId(null);
        }
      } finally {
        if (isMounted) {
          setIsTemplateLoading(false);
        }
      }
    };

    fetchPartyTemplates();

    return () => {
      isMounted = false;
    };
  }, [guesthouseId, initialTemplateId, opensReviewTab]);

  const selectedTemplate = partyTemplates.find(
    template => String(template.templateId) === String(selectedTemplateId),
  );
  const selectedDailyParty = useMemo(
    () =>
      dailyParties.find(
        party => String(party.partyId) === String(selectedPartyId),
      ) ?? null,
    [dailyParties, selectedPartyId],
  );
  const effectiveApplicationType =
    applicationType ??
    selectedTemplate?.applicationType ??
    (dailyParties.length > 1 ? 'ADVANCE' : null);
  const isAdvanceApplication = effectiveApplicationType === 'ADVANCE';

  useEffect(() => {
    if (
      !isAdvanceApplication ||
      initialPartyId == null ||
      String(selectedPartyId) !== String(initialPartyId)
    ) {
      return;
    }

    const selectedIndex = dailyParties.findIndex(
      party => String(party.partyId) === String(initialPartyId),
    );
    if (selectedIndex < 0) {
      return;
    }

    const scrollTimer = setTimeout(() => {
      dateSelectorScrollRef.current?.scrollTo({
        x: Math.max(0, selectedIndex * 120),
        animated: true,
      });
    }, 100);

    return () => clearTimeout(scrollTimer);
  }, [
    dailyParties,
    initialPartyId,
    isAdvanceApplication,
    selectedPartyId,
  ]);

  const loadedDailyScope = useRef(null);
  useFocusEffect(useCallback(() => {
    if (!selectedTemplateId) {
      loadedDailyScope.current = null;
      setApplicationType(null);
      setDailyParties([]);
      setSelectedPartyId(null);
      setIsDailyPartyLoading(false);
      return;
    }

    let isMounted = true;
    const scope = JSON.stringify([selectedTemplateId, initialPartyId]);
    const refreshing = loadedDailyScope.current === scope;

    const fetchDailyParties = async () => {
      try {
        if (!refreshing) {
          setIsDailyPartyLoading(true);
          setApplicationType(null);
          setDailyParties([]);
          setSelectedPartyId(null);
        }

        const response =
          await hostMeetApi.getTemplateDailyParties(selectedTemplateId);
        const data = response?.data ?? {};
        const parties = (Array.isArray(data?.parties) ? data.parties : [])
          .filter(
            party =>
              party?.partyId != null && typeof party?.partyDate === 'string',
          )
          .sort((a, b) => a.partyDate.localeCompare(b.partyDate));

        if (!isMounted) {
          return;
        }

        setApplicationType(
          data?.applicationType ??
            selectedTemplate?.applicationType ??
            (parties.length > 1 ? 'ADVANCE' : 'SAME_DAY'),
        );
        loadedDailyScope.current = scope;
        setDailyParties(parties);
        setSelectedPartyId(previous => {
          if (refreshing && parties.some(party => String(party.partyId) === String(previous))) {
            return previous;
          }
          return parties.find(
            party => String(party.partyId) === String(initialPartyId),
          )?.partyId ??
            parties[0]?.partyId ??
            null;
        });
      } catch (error) {
        if (!isMounted || refreshing) {
          return;
        }
        setApplicationType(selectedTemplate?.applicationType ?? null);
        setDailyParties([]);
        setSelectedPartyId(null);
      } finally {
        if (isMounted) {
          setIsDailyPartyLoading(false);
        }
      }
    };

    fetchDailyParties();

    return () => {
      isMounted = false;
    };
  }, [
    initialPartyId,
    selectedTemplate?.applicationType,
    selectedTemplateId,
  ]));

  useEffect(() => {
    const templates = opensReviewTab ? reviewTemplates : partyTemplates;
    if (
      !initialPartyId ||
      initialTemplateId ||
      !templates.length ||
      String(resolvedNotificationPartyRef.current) === String(initialPartyId)
    ) {
      return;
    }

    let isMounted = true;

    const resolveNotificationParty = async () => {
      const results = await Promise.all(
        templates.map(async template => {
          try {
            const response = await hostMeetApi.getTemplateDailyParties(
              template.templateId,
            );
            const parties = Array.isArray(response?.data?.parties)
              ? response.data.parties
              : [];
            return {template, parties};
          } catch (error) {
            return null;
          }
        }),
      );

      if (!isMounted) {
        return;
      }

      const matched = results.find(result =>
        result?.parties?.some(
          party => String(party.partyId) === String(initialPartyId),
        ),
      );

      if (!matched) {
        return;
      }

      resolvedNotificationPartyRef.current = initialPartyId;
      if (opensReviewTab) {
        setReviewTemplateId(matched.template.templateId);
      } else {
        setSelectedTemplateId(matched.template.templateId);
      }
    };

    resolveNotificationParty();

    return () => {
      isMounted = false;
    };
  }, [initialPartyId, initialTemplateId, opensReviewTab, partyTemplates, reviewTemplates]);

  const handleUpdateDailyParty = updates => {
    if (!selectedPartyId) {
      return;
    }
    setDailyParties(prev =>
      prev.map(party =>
        String(party.partyId) === String(selectedPartyId)
          ? {...party, ...updates}
          : party,
      ),
    );
  };
  const handleReservationApproved = partyId => {
    setDailyParties(prev =>
      prev.map(party =>
        String(party.partyId) === String(partyId)
          ? {
              ...party,
              numOfAttendance: (Number(party.numOfAttendance) || 0) + 1,
            }
          : party,
      ),
    );
  };
  const isReviewTab = activeChip === REVIEW_CHIP;
  const selectorTemplates = isReviewTab ? reviewTemplates : partyTemplates;
  const selectorTemplate = isReviewTab
    ? reviewTemplates.find(template => template.templateId === reviewTemplateId) ??
      reviewTemplates.find(template => String(template.templateId) === String(selectedTemplateId)) ??
      reviewTemplates[0]
    : selectedTemplate;

  return (
    <View style={styles.container}>
      {!isTemplateLoading && selectorTemplate ? (
        <View style={styles.partySelector}>
          <Text style={[FONTS.fs_12_medium, styles.sectionLabel]}>
            현재 관리 중인 콘텐츠
          </Text>
          <TouchableOpacity
            activeOpacity={0.8}
            style={styles.partyManagementCard}
            onPress={() => {
              if (selectorTemplates.length > 1) {
                setIsPartySelectorOpen(true);
              }
            }}>
            <View style={styles.partyManagementContent}>
              <Text
                numberOfLines={1}
                style={[FONTS.fs_16_semibold, styles.selectedPartyTitle]}>
                {selectorTemplate.partyTitle || '콘텐츠를 선택해주세요'}
              </Text>
              {!isReviewTab && effectiveApplicationType ? (
                <View style={styles.applicationTypeBadge}>
                  <Text
                    style={[
                      FONTS.fs_12_medium,
                      styles.applicationTypeBadgeText,
                    ]}>
                    {getApplicationTypeLabel(effectiveApplicationType)}
                  </Text>
                </View>
              ) : null}
            </View>
            {selectorTemplates.length > 1 ? (
              <View style={styles.changePartyButton}>
                <Text style={[FONTS.fs_12_medium, styles.changePartyText]}>
                  변경
                </Text>
                <ChevronRightIcon width={14} height={14} />
              </View>
            ) : null}
          </TouchableOpacity>
        </View>
      ) : null}

      {!isReviewTab && isAdvanceApplication && dailyParties.length > 0 ? (
        <View style={styles.dateSelectorSection}>
          <Text style={[FONTS.fs_12_medium, styles.dateSelectorLabel]}>
            관리할 날짜
          </Text>
          <ScrollView
            ref={dateSelectorScrollRef}
            style={styles.dateSelectorScroll}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.dateSelectorContent}>
            {dailyParties.map(party => {
              const isSelected =
                String(party.partyId) === String(selectedPartyId);
              return (
                <TouchableOpacity
                  key={String(party.partyId)}
                  activeOpacity={0.8}
                  style={[
                    styles.dateOption,
                    isSelected && styles.dateOptionSelected,
                  ]}
                  onPress={() => setSelectedPartyId(party.partyId)}>
                  <Text
                    style={[
                      FONTS.fs_14_semibold,
                      styles.dateOptionDate,
                      isSelected && styles.dateOptionTextSelected,
                    ]}>
                    {formatPartyDate(party.partyDate)}
                  </Text>
                  <View style={styles.dateOptionMetaRow}>
                    <Text
                      style={[
                        FONTS.fs_12_medium,
                        styles.dateOptionCount,
                        isSelected && styles.dateOptionTextSelected,
                      ]}>
                      {Number(party.numOfAttendance) || 0}/
                      {Number(party.maxAttendance) || 0}명
                    </Text>
                    <Text
                      style={[
                        FONTS.fs_12_medium,
                        styles.dateOptionStatus,
                        isSelected && styles.dateOptionTextSelected,
                      ]}>
                      · {getPartyStatusLabel(party.partyStatus)}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      {isTemplateLoading ? (
        <View style={styles.partySelector} accessible accessibilityLabel="콘텐츠를 불러오는 중">
          <View style={{width: 100, height: 14, borderRadius: 4, backgroundColor: COLORS.grayscale_200}} />
          <View style={[styles.partyManagementCard, {height: 56, backgroundColor: COLORS.grayscale_100}]} />
        </View>
      ) : (
        <>
          <View style={styles.chipRow}>
            {chips.map(chip => (
              <TouchableOpacity
                key={chip}
                activeOpacity={0.8}
                style={[styles.chip, activeChip === chip && styles.chipActive]}
                onPress={() => setActiveChip(chip)}>
                <Text style={[
                  FONTS.fs_14_medium,
                  activeChip === chip ? styles.chipTextActive : styles.chipText,
                ]}>
                  {chip}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          {isReviewTab && selectorTemplate ? (
            <PartyReviewList
              key={selectorTemplate.templateId}
              templateId={selectorTemplate.templateId}
            />
          ) : !selectorTemplate ? (
            <View style={styles.emptyContainer}>
              <Text style={[FONTS.fs_16_semibold, styles.emptyTitle]}>
                관리할 콘텐츠가 없습니다
              </Text>
              <Text style={[FONTS.fs_14_regular, styles.emptyDescription]}>
                {isReviewTab
                  ? '등록된 콘텐츠가 있으면 콘텐츠별 리뷰를 확인할 수 있어요.'
                  : '콘텐츠 정보에서 참여 신청을 켜면\n신청 현황과 날짜별 설정을 관리할 수 있어요.'}
              </Text>
            </View>
          ) : activeChip === chips[0] ? (
            <ReservationCheck
              key={`reservation-${selectedTemplateId}`}
              guesthouseId={guesthouseId}
              templateId={selectedTemplateId}
              partyTitle={selectedTemplate?.partyTitle}
              applicationType={effectiveApplicationType}
              dailyParties={dailyParties}
              selectedDailyParty={selectedDailyParty}
              isDailyPartyLoading={isDailyPartyLoading}
              initialReservationId={initialReservationId}
              onReservationApproved={handleReservationApproved}
            />
          ) : (
            <Settings
              key={`settings-${selectedTemplateId}`}
              guesthouseId={guesthouseId}
              selectedTemplateId={selectedTemplateId}
              selectedTemplate={selectedTemplate}
              selectedDailyParty={selectedDailyParty}
              isDailyPartyLoading={isDailyPartyLoading}
              onUpdateDailyParty={handleUpdateDailyParty}
            />
          )}
        </>
      )}

      <Modal
        visible={isPartySelectorOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setIsPartySelectorOpen(false)}>
        <TouchableWithoutFeedback onPress={() => setIsPartySelectorOpen(false)}>
          <View style={styles.modalOverlay}>
            <TouchableWithoutFeedback>
              <View style={styles.partySelectorModal}>
                <View style={styles.modalHandle} />
                <View style={styles.modalHeader}>
                  <Text style={[FONTS.fs_18_semibold, styles.modalTitle]}>
                    관리할 콘텐츠 선택
                  </Text>
                  <Text style={[FONTS.fs_12_medium, styles.modalDescription]}>
                    {isReviewTab
                      ? '리뷰를 확인할 콘텐츠를 선택해 주세요'
                      : '신청 중인 콘텐츠와 종료된 이벤트를 확인할 수 있어요'}
                  </Text>
                </View>

                <ScrollView
                  style={styles.partyOptionScroll}
                  showsVerticalScrollIndicator={false}>
                  {selectorTemplates.map(template => {
                    const isSelected =
                      String(template.templateId) ===
                      String(selectorTemplate?.templateId);
                    return (
                      <TouchableOpacity
                        key={String(template.templateId)}
                        activeOpacity={0.8}
                        style={[
                          styles.partyOption,
                          isSelected && styles.partyOptionSelected,
                        ]}
                        onPress={() => {
                          if (isReviewTab) {
                            setReviewTemplateId(template.templateId);
                          } else {
                            setSelectedTemplateId(template.templateId);
                          }
                          setIsPartySelectorOpen(false);
                        }}>
                        <Text
                          numberOfLines={2}
                          style={[
                            FONTS.fs_14_medium,
                            styles.partyOptionText,
                            isSelected && styles.partyOptionTextSelected,
                          ]}>
                          {template.partyTitle || '콘텐츠 이름 없음'}
                        </Text>
                        {isSelected ? (
                          <CheckIcon width={20} height={20} />
                        ) : null}
                        <EventBadge template={template} />
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
    </View>
  );
};

export default PartyReservation;
