#pragma once

#import <Foundation/Foundation.h>

NS_ASSUME_NONNULL_BEGIN

// Projects native Markdown text into the citation source stream, updating the selection in place.
FOUNDATION_EXPORT NSString *T3NitroCitationText(NSAttributedString *attributedText, NSRange *_Nullable selection);

NS_ASSUME_NONNULL_END
