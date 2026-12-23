#import "T3NitroCitationText.h"

#import "ENRMImageAttachment.h"
#import "ENRMLinkPillText.h"

// Desktop citation sources omit inline images. Drop only actual image attachments, not literal
// U+FFFC text, and remap both UTF-16 boundaries after the link-pill expansion has remapped them.
NSString *T3NitroCitationText(NSAttributedString *attributedText, NSRange *selection)
{
  NSAttributedString *expanded = ENRMAttributedStringByExpandingLinkPills(attributedText, selection);
  __block NSMutableString *text = nil;
  [expanded enumerateAttribute:NSAttachmentAttributeName
                       inRange:NSMakeRange(0, expanded.length)
                       options:NSAttributedStringEnumerationReverse
                    usingBlock:^(id value, NSRange image, __unused BOOL *stop) {
                      if (![value isKindOfClass:ENRMImageAttachment.class]) return;
                      if (selection) {
                        NSUInteger start = selection->location;
                        NSUInteger end = NSMaxRange(*selection);
                        start -= MIN(start - MIN(start, image.location), image.length);
                        end -= MIN(end - MIN(end, image.location), image.length);
                        *selection = NSMakeRange(start, end - start);
                      }
                      if (!text) text = [expanded.string mutableCopy];
                      [text deleteCharactersInRange:image];
                    }];
  return text ?: expanded.string;
}
