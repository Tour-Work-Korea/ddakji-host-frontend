import React, {useState} from 'react';
import {ActivityIndicator, Image, StyleSheet, Text, View} from 'react-native';
import {FONTS} from '@constants/fonts';
import {COLORS} from '@constants/colors';

const Inline = ({nodes = [], style}) => <Text style={[styles.body, style]}>{nodes.map((node, index) => node.type === 'hardBreak' ? '\n' : node.type === 'text' ? <Text key={index} style={[node.marks?.some(mark => mark.type === 'bold') && styles.boldText, node.marks?.some(mark => mark.type === 'underline') && styles.underlineText]}>{node.text}</Text> : null)}</Text>;

const RichIntroImage = ({attrs = {}}) => {
  const [aspectRatio, setAspectRatio] = useState(1.5);
  const [loaded, setLoaded] = useState(false);
  const widthPercent = typeof attrs.widthPercent === 'number'
    ? Math.min(100, Math.max(30, attrs.widthPercent))
    : 100;

  return <View style={[styles.imageContainer, {width: `${widthPercent}%`}]}>
    {!loaded && <View style={styles.imageSkeleton}><ActivityIndicator size="small" color={COLORS.grayscale_400} /></View>}
    <Image
      source={{uri: attrs.src}}
      style={[styles.image, {aspectRatio}, !loaded && styles.imageLoading]}
      resizeMode="contain"
      onLoad={event => {
        const {width, height} = event.nativeEvent.source ?? {};
        if (width > 0 && height > 0) {
          setAspectRatio(width / height);
        }
        setLoaded(true);
      }}
      onError={() => setLoaded(true)}
    />
  </View>;
};

const Nodes = ({nodes = [], ordered = false, start = 1}) => nodes.map((node, index) => {
  if (node.type === 'image') {return <RichIntroImage key={index} attrs={node.attrs} />;}
  if (node.type === 'heading') {return <View key={index} style={styles.heading}><Inline nodes={node.content} style={styles.headingText} /></View>;}
  if (node.type === 'paragraph') {return <View key={index} style={styles.paragraph}><Inline nodes={node.content} /></View>;}
  if (node.type === 'blockquote') {return <View key={index} style={styles.quote}><Nodes nodes={node.content} /></View>;}
  if (node.type === 'bulletList' || node.type === 'orderedList') {return <View key={index} style={styles.list}><Nodes nodes={node.content} ordered={node.type === 'orderedList'} start={node.attrs?.start || 1} /></View>;}
  if (node.type === 'listItem') {return <View key={index} style={styles.listRow}><Text style={styles.marker}>{ordered ? `${start + index}.` : '•'}</Text><View style={styles.listContent}><Nodes nodes={node.content} /></View></View>;}
  return null;
});
const RichIntroContent = ({document}) => <View><Nodes nodes={document?.content} /></View>;
const styles = StyleSheet.create({body: {...FONTS.fs_14_regular, color: COLORS.grayscale_800, lineHeight: 22}, boldText: {fontWeight: '700'}, underlineText: {textDecorationLine: 'underline'}, paragraph: {marginBottom: 8}, heading: {marginTop: 12, marginBottom: 8}, headingText: {...FONTS.fs_18_bold, lineHeight: 26, color: COLORS.grayscale_900}, imageContainer: {alignSelf: 'flex-start', marginVertical: 10, borderRadius: 12, overflow: 'hidden', backgroundColor: COLORS.grayscale_100}, image: {width: '100%', borderRadius: 12}, imageLoading: {opacity: 0}, imageSkeleton: {...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center'}, quote: {borderLeftWidth: 3, borderLeftColor: COLORS.grayscale_300, paddingLeft: 12, marginVertical: 8}, list: {marginVertical: 4}, listRow: {flexDirection: 'row'}, marker: {...FONTS.fs_14_regular, width: 24, lineHeight: 22}, listContent: {flex: 1}});
export default RichIntroContent;
