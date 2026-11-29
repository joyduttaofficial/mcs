import blueprint from '../../firebase-blueprint.json';

type BlueprintEntity = {
  properties: Record<
    string,
    {
      maxLength?: number;
      minLength?: number;
      pattern?: string;
    }
  >;
};

const entities = blueprint.entities as Record<string, BlueprintEntity>;

export const BLUEPRINT_LIMITS = {
  userAccount: {
    uidMax: entities.UserAccount.properties.uid.maxLength ?? 128,
    uidPattern: new RegExp(entities.UserAccount.properties.uid.pattern ?? '^[a-zA-Z0-9_\\-]+$'),
    displayNameMax: entities.UserAccount.properties.displayName.maxLength ?? 120,
    photoUrlMax: entities.UserAccount.properties.photoUrl.maxLength ?? 500,
  },
  userPrivate: {
    emailMax: entities.UserPrivateInfo.properties.email.maxLength ?? 160,
    phoneMax: entities.UserPrivateInfo.properties.phone.maxLength ?? 40,
    addressMax: entities.UserPrivateInfo.properties.address.maxLength ?? 300,
    cityMax: entities.UserPrivateInfo.properties.city.maxLength ?? 80,
  },
  wishlist: {
    productNameMax: entities.WishlistItem.properties.productName.maxLength ?? 160,
    productSlugMax: entities.WishlistItem.properties.productSlug.maxLength ?? 160,
    productSlugPattern: new RegExp(
      entities.WishlistItem.properties.productSlug.pattern ?? '^[a-zA-Z0-9_\\-]+$'
    ),
    categoryMax: entities.WishlistItem.properties.category.maxLength ?? 80,
    imageUrlMax: entities.WishlistItem.properties.imageUrl.maxLength ?? 500,
  },
  inquiry: {
    subjectMax: entities.PatronInquiry.properties.subject.maxLength ?? 180,
    messageMax: entities.PatronInquiry.properties.message.maxLength ?? 2000,
    preferredBranchMax: entities.PatronInquiry.properties.preferredBranch.maxLength ?? 120,
  },
  review: {
    customerNameMax: entities.PatronReview.properties.customerName.maxLength ?? 120,
    customerCityMax: entities.PatronReview.properties.customerCity.maxLength ?? 80,
    productNameMax: entities.PatronReview.properties.productName.maxLength ?? 160,
    titleMax: entities.PatronReview.properties.title.maxLength ?? 160,
    commentMax: entities.PatronReview.properties.comment.maxLength ?? 1500,
  },
};

export function clampString(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function sanitizeFirestoreSlug(value: string, maxLength = 160): string {
  const cleaned = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_\-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLength);
  return cleaned || 'item';
}

export function isValidDocumentId(id: string): boolean {
  return (
    typeof id === 'string' &&
    id.length >= 1 &&
    id.length <= BLUEPRINT_LIMITS.userAccount.uidMax &&
    BLUEPRINT_LIMITS.userAccount.uidPattern.test(id)
  );
}
