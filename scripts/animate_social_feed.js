const fs = require('fs');
let content = fs.readFileSync('apps/mobile/src/components/feed/SocialFeedFacebook.tsx', 'utf8');

// FacebookHeader
content = content.replace(
  /<TouchableOpacity\s+onPress=\{onSearchPress\}\s+style=\{styles\.fbIconCircle\}/g,
  '<PressableScale scaleTo={0.9} onPress={onSearchPress} style={styles.fbIconCircle}'
);
content = content.replace(
  /<TouchableOpacity\s+onPress=\{onNotificationsPress\}\s+style=\{styles\.fbIconCircle\}/g,
  '<PressableScale scaleTo={0.9} onPress={onNotificationsPress} style={styles.fbIconCircle}'
);
content = content.replace(
  /<TouchableOpacity\s+onPress=\{onMessagesPress\}\s+style=\{styles\.fbIconCircle\}/g,
  '<PressableScale scaleTo={0.9} onPress={onMessagesPress} style={styles.fbIconCircle}'
);
content = content.replace(
  /<TouchableOpacity\s+onPress=\{onMenuPress\}\s+style=\{styles\.fbIconCircle\}/g,
  '<PressableScale scaleTo={0.9} onPress={onMenuPress} style={styles.fbIconCircle}'
);

// Close tags for FacebookHeader
content = content.replace(
  /<\/TouchableOpacity>\s*\)\s*:\s*null\}\s*\{onNotificationsPress/g,
  '</PressableScale>) : null}\n          {onNotificationsPress'
);
content = content.replace(
  /<\/TouchableOpacity>\s*\)\s*:\s*null\}\s*\{onMessagesPress/g,
  '</PressableScale>) : null}\n          {onMessagesPress'
);
content = content.replace(
  /<\/TouchableOpacity>\s*\)\s*:\s*null\}\s*\{onMenuPress/g,
  '</PressableScale>) : null}\n          {onMenuPress'
);
content = content.replace(
  /<\/TouchableOpacity>\s*\)\s*:\s*null\}\s*<\/View>\s*<\/View>\s*<\/View>\s*\);\s*\};/g,
  '</PressableScale>) : null}\n        </View>\n      </View>\n    </View>\n  );'
);

// CreatePostCard actions
content = content.replace(
  /<TouchableOpacity onPress=\{onPressLive\} style=\{styles\.createActionBtn\} activeOpacity=\{0\.7\}>/g,
  '<PressableScale scaleTo={0.94} onPress={onPressLive} style={styles.createActionBtn}>'
);
content = content.replace(
  /<TouchableOpacity onPress=\{onPressPhoto\} style=\{styles\.createActionBtn\} activeOpacity=\{0\.7\}>/g,
  '<PressableScale scaleTo={0.94} onPress={onPressPhoto} style={styles.createActionBtn}>'
);
content = content.replace(
  /<TouchableOpacity onPress=\{onPressVerse\} style=\{styles\.createActionBtn\} activeOpacity=\{0\.7\}>/g,
  '<PressableScale scaleTo={0.94} onPress={onPressVerse} style={styles.createActionBtn}>'
);

// SocialFeedCard actions
content = content.replace(
  /<TouchableOpacity\s+onPress=\{onLikePress\}\s+style=\{styles\.postActionBtn\}\s+activeOpacity=\{0\.7\}>/g,
  '<PressableScale scaleTo={0.92} onPress={onLikePress} style={styles.postActionBtn}>'
);
content = content.replace(
  /<TouchableOpacity\s+onPress=\{onCommentPress\}\s+style=\{styles\.postActionBtn\}\s+activeOpacity=\{0\.7\}>/g,
  '<PressableScale scaleTo={0.92} onPress={onCommentPress} style={styles.postActionBtn}>'
);
content = content.replace(
  /<TouchableOpacity\s+onPress=\{onSharePress\}\s+style=\{styles\.postActionBtn\}\s+activeOpacity=\{0\.7\}>/g,
  '<PressableScale scaleTo={0.92} onPress={onSharePress} style={styles.postActionBtn}>'
);

// Replace closing </TouchableOpacity> inside postActionsBar
const actionsBarTarget = `<View style={styles.postActionsBar}>
        <PressableScale scaleTo={0.92} onPress={onLikePress} style={styles.postActionBtn}>
          <Heart
            size={19}
            color={isLiked ? '#E11D48' : colors.textSecondary}
            fill={isLiked ? '#E11D48' : 'none'}
          />
          <Text style={[styles.postActionLabel, isLiked && { color: '#E11D48', fontWeight: '700' }]}>
            {isLiked ? 'Béni' : 'Bénir'}
          </Text>
        </TouchableOpacity>

        <PressableScale scaleTo={0.92} onPress={onCommentPress} style={styles.postActionBtn}>
          <MessageCircle size={19} color={colors.textSecondary} />
          <Text style={styles.postActionLabel}>Commenter</Text>
        </TouchableOpacity>

        <PressableScale scaleTo={0.92} onPress={onSharePress} style={styles.postActionBtn}>
          <Share2 size={19} color={colors.textSecondary} />
          <Text style={styles.postActionLabel}>Partager</Text>
        </TouchableOpacity>
      </View>`;

const actionsBarReplacement = `<View style={styles.postActionsBar}>
        <PressableScale scaleTo={0.92} onPress={onLikePress} style={styles.postActionBtn}>
          <Heart
            size={19}
            color={isLiked ? '#E11D48' : colors.textSecondary}
            fill={isLiked ? '#E11D48' : 'none'}
          />
          <Text style={[styles.postActionLabel, isLiked && { color: '#E11D48', fontWeight: '700' }]}>
            {isLiked ? 'Béni' : 'Bénir'}
          </Text>
        </PressableScale>

        <PressableScale scaleTo={0.92} onPress={onCommentPress} style={styles.postActionBtn}>
          <MessageCircle size={19} color={colors.textSecondary} />
          <Text style={styles.postActionLabel}>Commenter</Text>
        </PressableScale>

        <PressableScale scaleTo={0.92} onPress={onSharePress} style={styles.postActionBtn}>
          <Share2 size={19} color={colors.textSecondary} />
          <Text style={styles.postActionLabel}>Partager</Text>
        </PressableScale>
      </View>`;

content = content.replace(actionsBarTarget, actionsBarReplacement);

// Also closing tags in CreatePostCard
const createActionsTarget = `<View style={styles.createActionsRow}>
        <PressableScale scaleTo={0.94} onPress={onPressLive} style={styles.createActionBtn}>
          <Radio size={18} color="#E11D48" />
          <Text style={styles.createActionText}>Direct</Text>
        </TouchableOpacity>

        <View style={styles.createActionSep} />

        <PressableScale scaleTo={0.94} onPress={onPressPhoto} style={styles.createActionBtn}>
          <ImageIcon size={18} color="#16A34A" />
          <Text style={styles.createActionText}>Photo/Média</Text>
        </TouchableOpacity>

        <View style={styles.createActionSep} />

        <PressableScale scaleTo={0.94} onPress={onPressVerse} style={styles.createActionBtn}>
          <BookOpen size={18} color="#2563EB" />
          <Text style={styles.createActionText}>Verset</Text>
        </TouchableOpacity>
      </View>`;

const createActionsReplacement = `<View style={styles.createActionsRow}>
        <PressableScale scaleTo={0.94} onPress={onPressLive} style={styles.createActionBtn}>
          <Radio size={18} color="#E11D48" />
          <Text style={styles.createActionText}>Direct</Text>
        </PressableScale>

        <View style={styles.createActionSep} />

        <PressableScale scaleTo={0.94} onPress={onPressPhoto} style={styles.createActionBtn}>
          <ImageIcon size={18} color="#16A34A" />
          <Text style={styles.createActionText}>Photo/Média</Text>
        </PressableScale>

        <View style={styles.createActionSep} />

        <PressableScale scaleTo={0.94} onPress={onPressVerse} style={styles.createActionBtn}>
          <BookOpen size={18} color="#2563EB" />
          <Text style={styles.createActionText}>Verset</Text>
        </PressableScale>
      </View>`;

content = content.replace(createActionsTarget, createActionsReplacement);

fs.writeFileSync('apps/mobile/src/components/feed/SocialFeedFacebook.tsx', content, 'utf8');
console.log('SocialFeedFacebook.tsx animated successfully!');
