# Admin API Contract

This document covers only the current admin API surface under `/api/v1/admin/**`.

Source of truth:
- `src/main/java/com/locnguyen/ecommerce/domains/admin/controller/*`
- `src/main/java/com/locnguyen/ecommerce/domains/notification/controller/AdminNotificationController.java`
- `src/main/java/com/locnguyen/ecommerce/domains/review/controller/AdminReviewController.java`
- related DTOs, services, and shared response types

Excluded on purpose:
- legacy admin-only review moderation routes under `/api/v1/reviews/**`
- all public/customer routes outside `/api/v1/admin/**`

Shared response, error, auth, enum, and pagination rules are defined in [api-common.md](./api-common.md).

---

## 1. Access model

- All routes here require `Authorization: Bearer <accessToken>`.
- Admin and staff users authenticate through the same public `POST /api/v1/auth/login` endpoint used by customers.
- The shared auth backend returns only the access token in the JSON response body for all user types.
- The shared auth backend stores the refresh token in an HttpOnly cookie for all user types.
- There is no separate admin login controller or separate admin refresh-token mechanism.
- URL-level access for `/api/v1/admin/**`: `STAFF`, `ADMIN`, or `SUPER_ADMIN`
- Some endpoints are stricter via `@PreAuthorize`.

Role summary by module:

- `ADMIN`, `SUPER_ADMIN` only:
  - admin products and variants
  - admin product attributes (and their values)
  - admin promotions
  - admin notifications broadcast
  - admin audit logs
  - admin users
  - admin customer mutations (`PATCH`/`DELETE` under `/api/v1/admin/customers`)
  - admin order cancel
  - admin inventory mutations
  - admin warehouse mutations
  - admin voucher mutations
- `STAFF`, `ADMIN`, `SUPER_ADMIN`:
  - category CRUD
  - brand CRUD
  - inventory reads
  - warehouse reads
  - order reads and non-cancel transitions
  - payments
  - shipments
  - invoices
  - admin customer reads (`GET` under `/api/v1/admin/customers`)

---

## 2. Product

### DTOs

- `ProductFilter`
  - `keyword`
  - `categoryId`
  - `brandId`
  - `status`
  - `minPrice`
  - `maxPrice`
  - `featured`
- `ProductListItemResponse`
  - `id`, `name`, `slug`, `shortDescription`, `thumbnailUrl`
  - `minPrice`, `maxPrice`
  - `status`, `featured`
  - `brandName`, `categoryNames`
  - `createdAt`
- `ProductDetailResponse`
  - `id`, `name`, `slug`, `shortDescription`, `description`
  - `status`, `featured`
  - `brand`, `categories`, `variants`, `media`
  - `createdAt`, `updatedAt`
- `CreateProductRequest`
  - `name`: required, max 255
  - `slug`: required, max 255
  - `shortDescription`: optional, max 500
  - `description`: optional
  - `brandId`: optional
  - `categoryIds`: optional list of UUID
  - `status`: optional
  - `featured`: optional
- `UpdateProductRequest`
  - partial update version of the same fields

### Variant DTOs

- `VariantResponse`
  - `id`, `productId`, `sku`, `barcode`, `variantName`
  - `basePrice`, `salePrice`, `compareAtPrice`
  - `weightGram`, `status`
  - `attributes`: list of `VariantAttributeResponse`
- `VariantAttributeResponse`
  - `attributeId`, `attributeName`, `attributeCode`
  - `valueId`, `value`, `displayValue`
- `MediaResponse`
  - `id`, `mediaUrl`, `mediaType`, `sortOrder`, `primary`, `variantId`
- `CreateProductMediaRequest`
  - provide exactly one of `mediaUrl` (HTTP/HTTPS URL, max 500) or a verified `storageKey`
  - `mediaType`: optional, defaults to `IMAGE`
  - `sortOrder`: optional, defaults to `0`, must be `>= 0`
  - `primary`: optional boolean
  - `variantId`: optional UUID; omit for product-level media
- `UpdateProductMediaRequest`
  - partial update of `mediaUrl`, `storageKey`, `mediaType`, `sortOrder`, `primary`, and `variantId`
  - supplied `mediaUrl` must be an HTTP/HTTPS URL with max length 500; supplied `sortOrder` must be `>= 0`
  - when changing the asset, provide exactly one of `mediaUrl` or `storageKey`; `storageKey` must identify a verified catalog image upload

### Catalog image upload

- `POST /api/v1/admin/catalog-uploads` accepts `{ purpose: "CATALOG_IMAGE", originalFilename, contentType, sizeBytes }` for JPEG, PNG, or WebP images up to 10 MiB.
- Response contains `storageKey`, short-lived `uploadUrl`, `expiresAt`, and `requiredContentType`. PUT the file directly to `uploadUrl` with that exact `Content-Type`; do not send the Admin bearer token to the storage host.
- `POST /api/v1/admin/catalog-uploads/complete` accepts `{ storageKey }` and returns the verified asset including `storageKey` and public `mediaUrl`.
- Attach a managed image to ProductMedia by sending its verified `storageKey`, never the presigned URL. External image/video URLs remain supported.
- `CreateVariantRequest`
  - `sku`: optional, max 100. Server generates one when blank or `autoGenerateSku=true`.
  - `autoGenerateSku`: optional boolean
  - `barcode`: optional, max 100. Uniqueness enforced when present.
  - `autoGenerateBarcode`: optional boolean — server generates when true or barcode blank
  - `variantName`: optional, max 255. Server builds from selected attribute display values when blank or `autoGenerateVariantName=true`.
  - `autoGenerateVariantName`: optional boolean
  - `basePrice`: required, `>= 0`
  - `salePrice`: optional, `>= 0`, must be `<= basePrice`
  - `compareAtPrice`: optional, `>= 0`, must be `>= basePrice`
  - `weightGram`: optional, must be `> 0` when present
  - `status`: optional
  - `attributeValueIds`: set of `ProductAttributeValue` UUIDs (must be `VARIANT`-typed; at most one value per attribute)
- `UpdateVariantRequest`
  - partial update version of the same fields. If `attributeValueIds` is provided, the variant's attribute set is replaced.

### Variant validation rules

- `attributeValueIds` must reference existing values whose attribute is of type `VARIANT`. Sending a `DESCRIPTIVE` attribute value yields `VARIANT_ATTRIBUTE_INVALID`.
- A variant cannot select more than one value from the same attribute (`VARIANT_ATTRIBUTE_INVALID`).
- The same attribute-value combination cannot occur twice within the same product (`VARIANT_COMBINATION_DUPLICATE`).
- `basePrice` is required and must be `>= 0`. `salePrice <= basePrice`. `compareAtPrice >= basePrice`. Violations yield `VARIANT_INVALID_PRICE`.
- `weightGram` must be `> 0` when present (`VARIANT_INVALID_WEIGHT`).
- Manually supplied `sku` must be unique (`SKU_ALREADY_EXISTS`); manually supplied `barcode` must be unique (`BARCODE_ALREADY_EXISTS`).

### GET `/api/v1/admin/products`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: list all products, including non-public statuses
- Soft-delete behavior:
  - soft-deleted products are excluded by default; `isDeleted=true` returns
    soft-deleted only, `includeDeleted=true` returns both
- Filters:
  - `keyword`, `categoryId`, `brandId`, `status`, `minPrice`, `maxPrice`, `featured`
  - `isDeleted`, `includeDeleted`
- Pagination:
  - `page`, `size`, `sort`
  - default: `size=20`, `sort=createdAt,desc`
- Keyword search:
  - When `keyword` is blank the standard JPA Specification is used.
  - When `keyword` has text MariaDB FULLTEXT is used:
    `MATCH(products.name, products.slug, products.search_text) AGAINST (? IN BOOLEAN MODE)`.
  - Search is case-insensitive and accent-insensitive (`Áo` → `ao`,
    `Đầm` → `dam`); reserved BOOLEAN MODE characters in user input are stripped.
  - Results are ordered by FULLTEXT relevance first, then by the requested
    `sort` (whitelisted: `createdAt`, `updatedAt`, `name`, `status`, `featured`).
  - `minPrice` / `maxPrice` must match the **same** variant; soft-deleted
    variants are excluded.
  - `products.search_text` is internal — never returned.
- Response:
  - `ApiResponse<PagedResponse<ProductListItemResponse>>`

### GET `/api/v1/admin/products/{id}`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: get full product detail without public status filtering
- Soft-delete behavior:
  - a soft-deleted product returns `PRODUCT_NOT_FOUND`
  - returned `categories[]` and `variants[]` exclude soft-deleted children
- Response:
  - `ApiResponse<ProductDetailResponse>`

### POST `/api/v1/admin/products`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: create product
- Reference behavior:
  - `brandId` and every `categoryId` must reference active rows
- Request body:
  - `CreateProductRequest`
- Current HTTP status:
  - `200 OK`
- Response:
  - `ApiResponse<ProductDetailResponse>`

### PATCH `/api/v1/admin/products/{id}`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: partial update product
- Product statuses: `DRAFT`, `PUBLISHED`, `ARCHIVED`
  - `ARCHIVED` hides the product from the storefront. The record remains available to Admin
    and its soft-delete state is unaffected.
- Reference behavior:
  - `brandId` and every `categoryId` must reference active rows
- Request body:
  - `UpdateProductRequest`
- Response:
  - `ApiResponse<ProductDetailResponse>`

### DELETE `/api/v1/admin/products/{id}`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: soft-delete product
- Response:
  - `ApiResponse<Void>`

### POST `/api/v1/admin/products/{productId}/media`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: add URL-based media to a product or one of its variants
- Request body:
  - `CreateProductMediaRequest`
- Current HTTP status:
  - `200 OK`
- Response:
  - `ApiResponse<MediaResponse>`

### PATCH `/api/v1/admin/products/{productId}/media/{mediaId}`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: partially update product media metadata. Setting `variantId` to `null` detaches the media from its variant.
- Request body:
  - `UpdateProductMediaRequest`
- Response:
  - `ApiResponse<MediaResponse>`

### DELETE `/api/v1/admin/products/{productId}/media/{mediaId}`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: remove media metadata only; the remote asset is not deleted.
- Response:
  - `ApiResponse<Void>`

### GET `/api/v1/admin/products/{productId}/variants`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: list variants for a product
- Soft-delete behavior:
  - soft-deleted variants are excluded by default
- Filters:
  - `isDeleted`, `includeDeleted`
- Response:
  - `ApiResponse<List<VariantResponse>>`

### POST `/api/v1/admin/products/{productId}/variants`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: create variant for a product
- Request body:
  - `CreateVariantRequest`
- Current HTTP status:
  - `200 OK`
- Response:
  - `ApiResponse<VariantResponse>`

### PATCH `/api/v1/admin/products/{productId}/variants/{variantId}`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: partial update variant
- Request body:
  - `UpdateVariantRequest`
- Response:
  - `ApiResponse<VariantResponse>`

### POST `/api/v1/admin/products/search/reindex`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: rebuild `products.search_text` for every active product.
  Run once after deploying the FULLTEXT migration (V17) and any time a bulk
  data fix has bypassed the create/update service path. Processes products
  in batches of 200 inside per-batch transactions.
- Response:
  - `ApiResponse<ReindexResult>` where `ReindexResult = { totalProcessed }`

### DELETE `/api/v1/admin/products/{productId}/variants/{variantId}`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: soft-delete variant
- Response:
  - `ApiResponse<Void>`

---

## 2.b Product Attribute

Reusable attribute definitions used to build variant pickers and tag descriptive product traits.

### DTOs

- `ProductAttributeFilter`
  - `type`: optional `VARIANT` or `DESCRIPTIVE`
  - `keyword`: optional partial, case-insensitive match on `name` or `code`
  - `isDeleted`, `includeDeleted`
- `ProductAttributeResponse`
  - `id`, `name`, `code`, `type`
  - `values`: list of `ProductAttributeValueResponse`
  - `createdAt`, `updatedAt`
- `ProductAttributeValueResponse`
  - `id`, `value`, `displayValue`
- `CreateProductAttributeRequest`
  - `name`: required, max 100
  - `code`: required, max 50 — normalized to upper snake-case server-side
  - `type`: required (`VARIANT` or `DESCRIPTIVE`)
  - `values`: optional list of `CreateProductAttributeValueRequest`
- `UpdateProductAttributeRequest`
  - partial update of the same fields. When `values` is provided, the value set is **replaced**.
- `CreateProductAttributeValueRequest`
  - `value`: required, max 100
  - `displayValue`: optional, max 100

### GET `/api/v1/admin/product-attributes`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: list product attributes (paginated). Pass `type=VARIANT` to fetch the dataset used by the variant attribute picker.
- Soft-delete behavior:
  - soft-deleted attributes are excluded by default
  - each returned `values[]` list excludes soft-deleted attribute values
- Filters:
  - `type`, `keyword`, `isDeleted`, `includeDeleted`
- Pagination:
  - `page`, `size`, `sort`
  - default: `size=20`, `sort=createdAt,desc`
- Response:
  - `ApiResponse<PagedResponse<ProductAttributeResponse>>`

### GET `/api/v1/admin/product-attributes/{id}`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: fetch one attribute
- Soft-delete behavior:
  - a soft-deleted attribute is treated as not found
- Errors:
  - `PRODUCT_ATTRIBUTE_NOT_FOUND` (404)
- Response:
  - `ApiResponse<ProductAttributeResponse>`

### POST `/api/v1/admin/product-attributes`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: create a product attribute (optionally seed initial values)
- Uniqueness rule:
  - `code` remains reserved even if an older attribute with the same code was soft-deleted, because the database unique constraint still applies
- Request body:
  - `CreateProductAttributeRequest`
- Errors:
  - `PRODUCT_ATTRIBUTE_CODE_ALREADY_EXISTS` (409)
  - `PRODUCT_ATTRIBUTE_VALUE_ALREADY_EXISTS` (409) — duplicate value in request
- Response:
  - `ApiResponse<ProductAttributeResponse>`

### PUT `/api/v1/admin/product-attributes/{id}`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: partial update. If `values` is provided, the value set is replaced. Existing values that are still in use by variants cannot be removed.
- Soft-delete behavior:
  - the target attribute must be active; a soft-deleted attribute returns `PRODUCT_ATTRIBUTE_NOT_FOUND`
  - soft-deleted values are not returned in the response payload
- Uniqueness rule:
  - attribute `code` and per-attribute `value` uniqueness still consider soft-deleted rows reserved
- Request body:
  - `UpdateProductAttributeRequest`
- Errors:
  - `PRODUCT_ATTRIBUTE_NOT_FOUND` (404)
  - `PRODUCT_ATTRIBUTE_CODE_ALREADY_EXISTS` (409)
  - `PRODUCT_ATTRIBUTE_VALUE_IN_USE` (409)
- Response:
  - `ApiResponse<ProductAttributeResponse>`

### DELETE `/api/v1/admin/product-attributes/{id}`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: soft-delete the attribute and soft-delete its values. There is no hard-delete behavior for product attributes or product attribute values through this API. Variant snapshots remain intact because `variant_attribute_values` join rows are not touched.
- Response:
  - `ApiResponse<Void>`

### POST `/api/v1/admin/product-attributes/{attributeId}/values`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: add a single value under an attribute
- Uniqueness rule:
  - a value remains reserved under the same attribute even if an older row with that value was soft-deleted
- Request body:
  - `CreateProductAttributeValueRequest`
- Errors:
  - `PRODUCT_ATTRIBUTE_NOT_FOUND` (404)
  - `PRODUCT_ATTRIBUTE_VALUE_ALREADY_EXISTS` (409)
- Response:
  - `ApiResponse<ProductAttributeValueResponse>`

### PUT `/api/v1/admin/product-attributes/{attributeId}/values/{valueId}`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: update a single attribute value
- Soft-delete behavior:
  - the attribute and value must both be active; soft-deleted rows return `PRODUCT_ATTRIBUTE_VALUE_NOT_FOUND`
- Request body:
  - `CreateProductAttributeValueRequest`
- Errors:
  - `PRODUCT_ATTRIBUTE_VALUE_NOT_FOUND` (404)
  - `PRODUCT_ATTRIBUTE_VALUE_ALREADY_EXISTS` (409)
- Response:
  - `ApiResponse<ProductAttributeValueResponse>`

### DELETE `/api/v1/admin/product-attributes/{attributeId}/values/{valueId}`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: soft-delete a single value. Rejected with `PRODUCT_ATTRIBUTE_VALUE_IN_USE` if any active variant still references it. There is no hard-delete behavior for attribute values through this API.
- Response:
  - `ApiResponse<Void>`

---

## 3. Category

### DTOs

- `CategoryFilter`
  - `name`
  - `slug`
  - `parentId`
  - `status`
  - `isDeleted`, `includeDeleted`
- `CategoryResponse`
  - `id`, `parentId`, `name`, `slug`, `description`, `imageUrl`
  - `status`, `sortOrder`, `createdAt`
- `CreateCategoryRequest`
  - `parentId`: optional
  - `name`: required, max 100
  - `slug`: required, max 255
  - `description`: optional
  - `imageUrl`: optional
  - `sortOrder`: optional
- `UpdateCategoryRequest`
  - partial update version of:
  - `parentId`, `name`, `slug`, `description`, `imageUrl`, `status`, `sortOrder`

### GET `/api/v1/admin/categories`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: list categories
- Soft-delete behavior:
  - soft-deleted categories are excluded by default
- Filters:
  - `name`, `slug`, `parentId`, `status`, `isDeleted`, `includeDeleted`
- Pagination:
  - `page`, `size`, `sort`
  - default: `size=20`
- Response:
  - `ApiResponse<PagedResponse<CategoryResponse>>`

### POST `/api/v1/admin/categories`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: create category
- Reference behavior:
  - `parentId`, when provided, must reference an active category
- Request body:
  - `CreateCategoryRequest`
- Current HTTP status:
  - `201 Created`
- Response:
  - `ApiResponse<CategoryResponse>`

### PATCH `/api/v1/admin/categories/{id}`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: partial update category
- Soft-delete behavior:
  - a soft-deleted category returns `CATEGORY_NOT_FOUND`
- Reference behavior:
  - `parentId`, when provided, must reference an active category
- Request body:
  - `UpdateCategoryRequest`
- Response:
  - `ApiResponse<CategoryResponse>`

### DELETE `/api/v1/admin/categories/{id}`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: soft-delete category
- Response:
  - `ApiResponse<Void>`

---

## 4. Brand

### DTOs

- `BrandFilter`
  - `name`
  - `status`
  - `isDeleted`, `includeDeleted`
- `BrandResponse`
  - `id`, `name`, `slug`, `logoUrl`, `description`
  - `sortOrder`, `status`, `createdAt`
- `CreateBrandRequest`
  - `name`: required, max 100
  - `slug`: required, max 255
  - `logoUrl`: optional
  - `description`: optional
- `UpdateBrandRequest`
  - partial update version of:
  - `name`, `slug`, `logoUrl`, `description`, `status`

### GET `/api/v1/admin/brands`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: list brands
- Soft-delete behavior:
  - soft-deleted brands are excluded by default
- Filters:
  - `name`, `status`, `isDeleted`, `includeDeleted`
- Pagination:
  - `page`, `size`, `sort`
  - default: `size=20`, `sort=sortOrder,asc`
- Response:
  - `ApiResponse<PagedResponse<BrandResponse>>`

### POST `/api/v1/admin/brands`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: create brand
- Request body:
  - `CreateBrandRequest`
- Current HTTP status:
  - `201 Created`
- Response:
  - `ApiResponse<BrandResponse>`

### PATCH `/api/v1/admin/brands/{id}`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: partial update brand
- Soft-delete behavior:
  - a soft-deleted brand returns `BRAND_NOT_FOUND`
- Request body:
  - `UpdateBrandRequest`
- Response:
  - `ApiResponse<BrandResponse>`

### DELETE `/api/v1/admin/brands/{id}`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: soft-delete brand
- Response:
  - `ApiResponse<Void>`

---

## 4.a Conditional updates for Quick Edit

The admin Brand, Category and Customer list items, detail reads and write responses expose `writeVersion` as an opaque string. Clients must copy the value as received from the row they reviewed. It is scoped to that record. Public catalog responses omit it.

Send `writeVersion` in the JSON body of:

- `PATCH /api/v1/admin/brands/{id}` with the changed `status`.
- `PATCH /api/v1/admin/categories/{id}` with the changed `status` and/or `sortOrder`.
- `PATCH /api/v1/admin/customers/{id}/status` with the new account `status`.

A successful write returns the latest values and current version in `data`. Same-value requests can return the current version without changing the record. Legacy clients can omit the field and continue to use the original partial-update behavior.

A stale version returns HTTP 409 with code `CONCURRENT_MODIFICATION` and leaves the resource unchanged. Recover using the authorized admin GET for that record, including `GET /api/v1/admin/brands/{id}`. Review the returned server values and obtain fresh confirmation before submitting another change. Missing or deleted resources keep their existing 404 behavior. The existing role checks apply before the version check.

Brand and Category use their persisted entity versions. Customer combines its profile version with the linked account version so a profile edit or account write can invalidate the original snapshot. Recording a successful sign-in does not change that snapshot. Customer status sort uses the linked User status and continues to accept the existing `sort=status,asc` or `sort=status,desc` query.

## 4.b Carrier

Carrier catalog and per-store carrier configuration used by shipment creation.

### DTOs

- `CarrierFilter`
  - `keyword`
  - `providerType`
  - `status`
  - `enabled`
- `CarrierResponse`
  - `id`, `code`, `name`, `providerType`, `status`
  - `logoUrl`, `description`
  - `configEnabled`, `baseUrl`
  - `hasApiKey`, `hasSecretKey`, `hasWebhookSecret`
  - `connectionStatus`, `lastHealthCheckAt`, `lastHealthCheckError`
  - `createdAt`, `updatedAt`
- `CreateCarrierRequest`
  - `code`: required, max 50
  - `name`: required, max 200
  - `providerType`: required enum, currently supports `MANUAL`, `MOCK`, `AHAMOVE`, `GHN`, `GHTK`
  - `status`: optional, defaults to `ACTIVE`
  - `logoUrl`, `description`: optional, max 500
- `UpdateCarrierRequest`
  - partial update version of:
  - `code`, `name`, `providerType`, `status`, `logoUrl`, `description`
- `UpdateCarrierConfigRequest`
  - `apiKey`, `secretKey`, `webhookSecret`: optional plain-text inputs; server encrypts before persistence
  - `baseUrl`: optional, max 500
  - `enabled`: optional boolean
  - raw legacy configuration is not accepted or returned by normal admin operations
- `UpdateAhamoveIntegrationRequest`
  - `apiKey`, `secretKey`, `webhookSecret`: optional plain-text secret inputs; encrypted before persistence
  - `baseUrl`: optional, max 500
  - `enabled`: optional boolean
  - `phone`: optional, max 50, provider account phone used to mint AhaMove bearer tokens
  - `brandName`: optional, max 200
  - `pickupWarehouseId`: optional UUID of the active warehouse that owns pickup details; the Admin UI uses it for pickup configuration
  - `defaultServiceCode`: optional, max 100; required when AhaMove is enabled, typically `BIKE` in staging
  - `defaultPaymentMethod`: optional, max 50, typically `CASH`
- `AhamoveIntegrationResponse`
  - `carrierId`, `carrierCode`, `carrierName`
  - `enabled`, `baseUrl`
  - `hasApiKey`, `hasSecretKey`, `hasWebhookSecret`
  - `phone`, `brandName`
  - `pickupWarehouseId`
  - `defaultServiceCode`, `defaultPaymentMethod`
  - `connectionStatus`, `lastHealthCheckAt`, `lastHealthCheckError`
  - `maskedWebhookToken`
- `TestAhamoveConnectionRequest`
  - optional connection overrides used only for the current test:
  - `apiKey`, `baseUrl`, `phone`
- `AhamoveConnectionTestResponse`
  - `success`
  - `status`: `NOT_CONFIGURED`, `CONNECTED`, `FAILED`
  - `message`
  - `resolvedBaseUrl`, `resolvedPhone`
- `AhamoveWebhookTokenResponse`
  - `token`: raw token returned exactly once when generated
  - `maskedToken`
  - `generatedAt`
- `AhamoveWebhookSetupResponse`
  - `webhookUrl`
  - `authHeader`
  - `authScheme`
  - `hasWebhookToken`
  - `maskedWebhookToken`
  - `instructions`
- `ToggleCarrierRequest`
  - `active`: required boolean

### GET `/api/v1/admin/carriers`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: list carriers
- Filters:
  - `keyword`, `providerType`, `status`, `enabled`
- Pagination:
  - `page`, `size`, `sort`
  - default: `size=20`, `sort=createdAt,asc`
- Response:
  - `ApiResponse<PagedResponse<CarrierResponse>>`

### GET `/api/v1/admin/carriers/{id}`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: get one carrier and its config flags
- Response:
  - `ApiResponse<CarrierResponse>`

### POST `/api/v1/admin/carriers`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: create a carrier catalog entry
- Request body:
  - `CreateCarrierRequest`
- Current HTTP status:
  - `201 Created`
- Response:
  - `ApiResponse<CarrierResponse>`

### PATCH `/api/v1/admin/carriers/{id}`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: partial update carrier metadata
- Request body:
  - `UpdateCarrierRequest`
- Response:
  - `ApiResponse<CarrierResponse>`

### PUT `/api/v1/admin/carriers/{id}/config`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: save or update generic per-store carrier config
- Production note:
  - this endpoint remains supported for backward compatibility
  - production admin UI should use provider-specific typed integration endpoints when available
- Sensitive-field handling:
  - raw secrets are accepted only in the request body
  - secrets are encrypted before persistence
  - responses never return raw `apiKey`, `secretKey`, or `webhookSecret`
  - responses expose only boolean flags: `hasApiKey`, `hasSecretKey`, `hasWebhookSecret`
- Response:
  - `ApiResponse<CarrierResponse>`

### GET `/api/v1/admin/carriers/{id}/integration/ahamove`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: get typed production-facing AhaMove integration settings for one carrier
- Response:
  - `ApiResponse<AhamoveIntegrationResponse>`

### PUT `/api/v1/admin/carriers/{id}/integration/ahamove`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: save structured AhaMove integration settings without forcing admin users to hand-write raw configuration JSON
- Behavior:
  - secrets are encrypted before persistence
  - account fields, shipment defaults, and managed pickup-warehouse selection are persisted in dedicated columns
  - normal admin responses never expose raw legacy configuration data
  - when `enabled=true`, the backend validates that the effective config is complete enough for runtime use
- AhaMove staging notes:
  - base URL default: `https://partner-apistg.ahamove.com`
  - partner portal: `https://partnerstg.ahamove.com/v2/records`
  - store/account phone: `84338710667`
  - brand/store name: `Locen Studio`
  - never store real API keys in docs or source; use encrypted carrier config or env placeholders only
- Response:
  - `ApiResponse<AhamoveIntegrationResponse>`

### POST `/api/v1/admin/carriers/{id}/integration/ahamove/test-connection`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: validate that the current or overridden AhaMove credentials can mint a provider access token
- Request body:
  - `TestAhamoveConnectionRequest`
- Behavior:
  - safe transient test only; does not create a shipment
  - if a persisted carrier config exists, the backend updates `connectionStatus`, `lastHealthCheckAt`, and `lastHealthCheckError`
- Response:
  - `ApiResponse<AhamoveConnectionTestResponse>`

### POST `/api/v1/admin/carriers/{id}/integration/ahamove/webhook-token`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: rotate and persist a new webhook token for AhaMove callbacks
- Behavior:
  - returns the raw token exactly once in the response
  - subsequent read APIs return only a masked value
- Response:
  - `ApiResponse<AhamoveWebhookTokenResponse>`

### GET `/api/v1/admin/carriers/{id}/integration/ahamove/webhook-setup`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: return the public webhook URL and header/token setup instructions for the AhaMove partner portal
- Runtime prerequisite:
  - `app.carrier.webhook-public-base-url` must be configured on the backend deployment
- Response:
  - `ApiResponse<AhamoveWebhookSetupResponse>`

### PATCH `/api/v1/admin/carriers/{id}/toggle`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: enable or disable a carrier catalog entry by switching `status` between `ACTIVE` and `INACTIVE`
- Request body:
  - `ToggleCarrierRequest`
- Response:
  - `ApiResponse<CarrierResponse>`

### Carrier error codes

- `CARRIER_NOT_FOUND`
- `CARRIER_CONFIG_MISSING`
- `CARRIER_CONFIG_DISABLED`
- `CARRIER_REQUEST_FAILED`
- `CARRIER_WEBHOOK_SIGNATURE_INVALID`
- `CARRIER_PROVIDER_STATUS_UNKNOWN`
- `CARRIER_PROVIDER_NOT_SUPPORTED`

---

### Shipping policy (#88)

Use `/api/v1/admin/policies/shipping` to list and create versions. Add `/{version}` to read or update a draft, `/publish` or `/archive` for status changes, and `/history` for paginated audit history. Request `/capabilities` before displaying restricted actions. Edit and status changes require the last loaded revision and return 409 if stale. All dates are ISO 8601 instants. See the [Backend delivery estimate rollout](https://github.com/NguyenVanLoc2002/ecommerce-backend/blob/dev/docs/checkout-order-operations.md#delivery-estimates) for ETA availability and saved order estimates.

The /shipping-calendars screen uses /api/v1/admin/shipping/calendars for managing independent carrier and warehouse calendars. Preview and audit routes use the persisted version. Editing requires the current revision and an explicit Backend grant.

The /delivery-rules screen uses /api/v1/admin/shipping/delivery-rules for two-level destinations, carrier applicability, schedule priorities, preview, and revision history. Activation requires coverage evidence and an enabled service.

## 5. Inventory

See the [Backend inventory lifecycle](https://github.com/NguyenVanLoc2002/ecommerce-backend/blob/dev/docs/checkout-order-operations.md#inventory-lifecycle) for stock movements and how order reservations are created and released.

### DTOs

- `InventoryFilter`
  - `variantId`
  - `warehouseId`
  - `productId`
  - `sku`
  - `keyword`
  - `variantStatus`
  - `outOfStock`
  - `lowStock`
  - `lowStockThreshold`
- `InventoryResponse`
  - `id`, `variantId`, `variantName`, `sku`
  - `warehouseId`, `warehouseName`
  - `onHand`, `reserved`, `available`
  - `updatedAt`, `version`
- `StockFilter`
  - `variantId`
  - `warehouseId`
  - `movementType`
- `StockMovementResponse`
  - `id`, `variantId`, `variantName`, `sku`
  - `warehouseId`, `warehouseName`
  - `movementType`, `quantity`
  - `referenceType`, `referenceId`, `note`
  - `beforeOnHand`, `beforeReserved`, `beforeAvailable`
  - `afterOnHand`, `afterReserved`, `afterAvailable`
  - `createdBy`, `createdAt`
- `AdjustStockRequest`
  - `variantId`: required
  - `warehouseId`: required
  - `quantity`: required, integer
  - `movementType`: required, one of `ADJUST`, `IMPORT`, `EXPORT`, `RETURN`
  - `note`: optional, max 500
- `ReserveStockRequest`
  - `variantId`: required
  - `warehouseId`: required
  - `quantity`: required, positive
  - `referenceType`: optional
  - `referenceId`: optional
  - `expiresAt`: optional

### GET `/api/v1/admin/inventories`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: list inventory records
- Filters:
  - `variantId`, `warehouseId`, `productId`, `sku`, `keyword`, `variantStatus`, `outOfStock`, `lowStock`, `lowStockThreshold`
- Pagination:
  - `page`, `size`, `sort`
  - default: `size=20`, `sort=updatedAt,desc`
- Response:
  - `ApiResponse<PagedResponse<InventoryResponse>>`

### Inventory XLSX

The Stock Levels page reads effective GLOBAL grants from `GET /api/v1/admin/permissions/me`. Template and export require `inventory.export`. Upload, job status, preview, confirmation and result download require `inventory.write`. The server enforces role, permission and job ownership on every action.

- `POST /api/v1/admin/inventories/export` accepts `TEMPLATE`, `ALL`, `FILTERED` with a `filter` object, or `SELECTED` with `inventoryIds` from the inventory list. Filtered export uses all matching rows across pages. The XLSX response exposes `Content-Disposition`, `X-Inventory-Row-Count` and `X-Inventory-Warehouse-Count`. Narrow the request for `INVENTORY_EXPORT_LIMIT_EXCEEDED`.
- `POST /api/v1/admin/inventories/count-imports` accepts multipart `file` and returns a queued or existing job. `GET /{batchId}` polls or reopens the job, `GET /{batchId}/rows` pages the preview, `POST /{batchId}/commit` sends the latest reviewed `previewToken`, and `GET /{batchId}/result` downloads the XLSX report.
- A stale stock conflict requires a fresh export and preview. An invalid batch can be corrected and uploaded again with the same workbook batch code. Confirmation replay with the same committed token returns the same result.

[Backend inventory contract](https://github.com/NguyenVanLoc2002/ecommerce-backend/blob/15681b9a51982961040ae5edc29bd3ce0d3efa48/docs/admin-api-contract.md#5-inventory)

### GET `/api/v1/admin/inventories/variant/{variantId}`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: inventory levels for one variant across warehouses
- Response:
  - `ApiResponse<List<InventoryResponse>>`

### GET `/api/v1/admin/inventories/warehouse/{warehouseId}`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: inventory levels inside one warehouse
- Response:
  - `ApiResponse<List<InventoryResponse>>`

### GET `/api/v1/admin/inventories/variant/{variantId}/warehouse/{warehouseId}`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: inventory detail for one variant in one warehouse
- Response:
  - `ApiResponse<InventoryResponse>`

### GET `/api/v1/admin/inventories/movements`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: stock movement history
- Filters:
  - `variantId`, `warehouseId`, `movementType`
- Pagination:
  - `page`, `size`, `sort`
  - controller default: `size=20`
  - repository query orders by `createdAt DESC`
- Response:
  - `ApiResponse<PagedResponse<StockMovementResponse>>`

### POST `/api/v1/admin/inventories/adjust`

- Access: `ADMIN`, `SUPER_ADMIN`
- `ADJUST` takes a signed, nonzero delta. `IMPORT` and `RETURN` add a positive quantity. `EXPORT` removes a positive quantity.
- This endpoint records one stock transaction for an existing variant/warehouse pair. The resulting on-hand stock must remain at or above reserved stock.
- Stock, version and movement are committed together. The response carries the server's before/after on-hand, reserved and available balances.
- Request body:
  - `AdjustStockRequest`
- Response:
  - `ApiResponse<StockMovementResponse>`

### GET `/api/v1/admin/inventories/reservations`

- ADMIN/SUPER_ADMIN need effective global reservation access. STAFF can read reservations only from active warehouses where the account has effective reservation access.
- Omitting `warehouseId` lists reservations across all authorized warehouses. A syntactically valid warehouse ID outside the STAFF scope, an inactive warehouse, or loss of all eligible warehouses results in 403. A valid authorized query with no matches returns 200 and an empty `items` array.
- `GET /api/v1/admin/permissions/me/reservation-warehouses` returns `data.global` and `data.warehouseIds`. Use these to enable Reservations navigation and limit the filter to eligible active warehouses. Discard displayed reservation data after a 403.
- Optional filters: `orderId`, `warehouseId`, `variantId` (UUIDs), and `status` (`ACTIVE`, `RELEASED`, `EXPIRED`, `CANCELLED`). The API reports both fulfillment and release as `RELEASED`.
- Response: `ApiResponse<PagedResponse<AdminReservationResponse>>` with `id`, `orderId`, `orderCode`, `variantId`, `variantSku`, `variantName`, `warehouseId`, `warehouseName`, `quantity`, `status`, `expiresAt` and `createdAt`. Order, warehouse and expiry fields can be null.
- Pagination uses zero-based `page`, default `size=20` and `sort=createdAt,desc`. An empty page with valid offset returns 200 and metadata. An offset greater than 2147483647 returns 400.

### POST `/api/v1/admin/inventories/reserve`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: create manual reservation record
- Request body:
  - `ReserveStockRequest`
- Response:
  - `ApiResponse<InventoryReservation>`
- Stable scalar fields on the current returned entity:
  - `id`
  - `referenceType`
  - `referenceId`
  - `quantity`
  - `status`
  - `expiresAt`
  - `createdAt`
  - `createdBy`
  - `updatedAt`
  - `updatedBy`
- Note:
  - the controller returns the JPA entity directly, not a dedicated DTO
  - nested `variant` and `warehouse` objects should not be treated as a stable contract

### POST `/api/v1/admin/inventories/release`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: release reservations by reference
- Request params:
  - `referenceType`
  - `referenceId`
- Response:
  - `ApiResponse<Void>`

---

## 6. Warehouse

### DTOs

- `WarehouseResponse`
  - `id`, `name`, `code`, `location`, `status`, `createdAt`
  - pickup profile: `pickupAddress`, `pickupShortAddress`, `pickupContactName`, `pickupContactPhone`, `pickupLat`, `pickupLng`
- `CreateWarehouseRequest`
  - `name`: required, max 100
  - `code`: required, max 50, pattern `^[A-Za-z0-9_-]+$`
  - `location`: optional, max 255
  - pickup profile fields are optional unless the warehouse is selected for a carrier integration
- `UpdateWarehouseRequest`
  - partial update version of:
  - `name`, `location`, `status`, and pickup profile fields

### GET `/api/v1/admin/warehouses`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: list warehouses
- Soft-delete behavior:
  - soft-deleted warehouses are excluded by default
- Filters:
  - `status`, `isDeleted`, `includeDeleted`
- Response:
  - `ApiResponse<List<WarehouseResponse>>`

### GET `/api/v1/admin/warehouses/{id}`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: get warehouse by ID
- Soft-delete behavior:
  - a soft-deleted warehouse returns `WAREHOUSE_NOT_FOUND`
- Response:
  - `ApiResponse<WarehouseResponse>`

### POST `/api/v1/admin/warehouses`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: create warehouse
- Request body:
  - `CreateWarehouseRequest`
- Current HTTP status:
  - `200 OK`
- Response:
  - `ApiResponse<WarehouseResponse>`

### PATCH `/api/v1/admin/warehouses/{id}`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: partial update warehouse
- Request body:
  - `UpdateWarehouseRequest`
- Omit `pickupAddress` to keep it. Send a blank value to clear it. A changed address invalidates the saved pin unless a newly confirmed pair is supplied.
- Omit both coordinate fields to leave the pair untouched when the address is unchanged. Send both as JSON `null` to clear the pin. Set both as numbers within latitude ±90 and longitude ±180. A partial pair is rejected.
- Send `pickupCoordinatesVerified: true` with both coordinates after the operator confirms the pin for a changed address. The flag applies to that request. A draft can be saved without coordinates.
- An incomplete warehouse may still be configured as the default pickup. AhaMove reports `pickupWarehouse` in `missingQuoteFields` and blocks new quotes and bookings until the profile is complete.
- Response:
  - `ApiResponse<WarehouseResponse>`

### DELETE `/api/v1/admin/warehouses/{id}`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: soft-delete warehouse
- Response:
  - `ApiResponse<Void>`

---

## 7. Order

### DTOs

- `OrderAdminFilter`
  - `customerId`
  - `status`
  - `paymentStatus`
- `AdminOrderListItemResponse`
  - `id`, `orderCode`
  - `customerId`, `customerNameSnapshot`, `customerEmailSnapshot`, `customerSnapshotAvailable`
  - `customerName`, `customerEmail`, `currentCustomerProfileAvailable`
  - `status`, `paymentMethod`, `paymentStatus`
  - `totalItems`, `totalAmount`
  - `createdAt`
- `OrderResponse`
  - `id`, `orderCode`, `customerId`
  - `status`, `paymentMethod`, `paymentStatus`
  - `receiverName`, `receiverPhone`
  - `shippingStreet`, `shippingWard`, `shippingDistrict`, `shippingCity`, `shippingPostalCode`
  - `carrierId`, `carrierCode`, `carrierName`, `carrierProviderType`
  - `subTotal`, `discountAmount`, `shippingFee`, `totalAmount`
  - `voucherCode`, `customerNote`
  - `items`
  - `createdAt`
- `OrderItemResponse`
  - `id`, `variantId`, `productName`, `variantName`, `sku`, `productImageUrl`
  - `unitPrice`, `salePrice`, `quantity`, `lineTotal`

### GET `/api/v1/admin/orders`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: list orders
- Filters:
  - `customerId` is the customer profile ID (`AdminCustomerResponse.id`).
  - `status`, `paymentStatus`, `paymentMethod`, `shipmentStatus`
  - `keyword` searches order code and snapshot/current customer name or email.
  - `createdFrom` and `createdTo` are inclusive ISO local date-times in the backend's UTC convention.
- Pagination:
  - `page`, `size` (default 20)
  - `sort` accepts `orderCode`, `status`, `createdAt` and `totalAmount`. Default `createdAt,desc`.
- Response:
  - `ApiResponse<PagedResponse<AdminOrderListItemResponse>>`

### GET `/api/v1/admin/orders/{id}`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: get order by ID
- Response:
  - `ApiResponse<OrderResponse>`
- Order/carrier note:
  - when the customer selected a checkout carrier, the order response includes a persisted carrier snapshot
  - shipment creation may reuse this snapshot if the admin shipment request omits both `carrierId` and `carrier`

### GET `/api/v1/admin/orders/code/{orderCode}`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: get order by order code
- Response:
  - `ApiResponse<OrderResponse>`

### POST `/api/v1/admin/orders/{id}/confirm`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: confirm order
- Status transition note:
  - `PENDING -> CONFIRMED`
  - `AWAITING_PAYMENT -> CONFIRMED`
  - `REFUND_REQUIRED` attention on a cancelled but paid order requires Admin reconciliation and a manual refund; payment transaction history marks late success.
  - online orders must already be paid
- Response:
  - `ApiResponse<OrderResponse>`

### POST `/api/v1/admin/orders/{id}/process`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: move order to processing
- Status transition note:
  - `CONFIRMED -> PROCESSING`
- Response:
  - `ApiResponse<OrderResponse>`

### POST `/api/v1/admin/orders/{id}/deliver`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: mark order delivered
- Status transition note:
  - `SHIPPED -> DELIVERED`
- Response:
  - `ApiResponse<OrderResponse>`

### POST `/api/v1/admin/orders/{id}/complete`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: complete order and commit reserved stock
- Status transition note:
  - `DELIVERED -> COMPLETED`
- Response:
  - `ApiResponse<OrderResponse>`

### POST `/api/v1/admin/orders/{id}/cancel`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: cancel order and release reservations
- Response:
  - `ApiResponse<OrderResponse>`

---

### Returns and exchanges

`GET /api/v1/admin/returns/{orderId}/{returnId}` returns the request, optional persisted receipt and inspection, the linked refund when one exists, and persisted exchanges with the effective hold status. A pending refund is an amount reserved for settlement.

`GET /api/v1/admin/returns` lists requests for `ADMIN` and `SUPER_ADMIN`. Optional filters are `status` and `orderId`. The response uses standard pagination and includes request ID, order ID, status, reason, note, creation timestamp, and requested item quantities.

Backend contract confirmed against [backend PR #80](https://github.com/NguyenVanLoc2002/ecommerce-backend/pull/80). Return state is separate from the order, forward shipment, and payment status.

- Product and category create/update accept optional `returnPolicy` values `STANDARD`, `SEALED_ONLY`, `REVIEW_REQUIRED`, and `CUSTOMIZED_FINAL_SALE`. Checkout snapshots the strictest configured policy across the product and its non-deleted categories.
- Return actions require `ADMIN` or `SUPER_ADMIN`. Paths below are relative to `/api/v1/admin/orders/{orderId}/returns/{returnId}`.

| POST path | Request and outcome |
| --- | --- |
| `/verify-delivery` | `reason` and `deliveredAt` in UTC. Checks the 14-day window against the original request time. |
| `/approve`, `/reject` | `reason`. Records an audited decision. |
| `/receive` | `note`, received `items` with `orderItemId` and `quantity`, and optional `carrier`, `trackingNumber`, `trackingAt`, `evidenceReference`. |
| `/inspect` | `note` and a disposition for each received line using `quantity`, `restock`, and `damaged`. Supply `warehouseId` when restocking. |
| `/exchanges` | `orderItemId`, `variantId`, `warehouseId`, `quantity`, and optional `historicalPriceEvidence`. Uses checkout price evidence and holds inventory for 48 hours. |
| `/exchanges/{exchangeId}/cancel` | Releases the reservation. |
| `/exchanges/{exchangeId}/replacement` | Creates a linked replacement after inspection from a valid hold. Returns the same replacement on replay. |
| `/refund` | Prepares a `PENDING` partial refund after inspection, reserves the amount against the original payment, and returns the existing refund on replay. |

Send `Idempotency-Key` for decisions, receipt, inspection, and creating an exchange reservation. Reservation responses include `PRICE_REVIEW_REQUIRED`, `DIFFERENT_PRICE`, `WAITING_CUSTOMER_CHOICE`, `RESERVED`, and `HOLD_EXPIRED`. A replacement order exposes `replacementForOrderId` in detail, uses `EXCHANGE` and `NOT_REQUIRED`, and has no separate payment or sales invoice.

Return refund preparation uses saved net line values. Original shipping is included for a single full-order shop-fault return. `RETURN_REFUND_REVIEW_REQUIRED` identifies insufficient historical allocation data. Use `/refund/paypal/verify` to verify a PayPal refund ID. Use `/refund/cod/evidence` to record a transfer reference and `/refund/cod/confirm` for confirmation by a different Admin. Pending outcomes do not settle the refund. Missing historical capture or conversion data requires reconciliation. The legacy refund-completion API rejects refunds linked to a Return.

## 8. Payment

### DTOs

- `PaymentFilter`
  - `method`
  - `status`
  - `orderCode`
  - `dateFrom`
  - `dateTo`
- `PaymentResponse`
  - `id`, `orderId`, `orderCode`, `paymentCode`
  - `method`, `status`, `amount`, `paidAt`, `createdAt`
  - `transactions`
- `TransactionResponse`
  - `id`, `transactionCode`, `status`, `amount`
  - `method`, `provider`, `providerTxnId`
  - `referenceType`, `referenceId`, `note`
  - `createdAt`
- `RefundRequest`
  - `amount`: required, `>= 0.01`
  - `reason`, `note`: optional, max 500 each
- `RefundResponse`
  - `id`, `paymentId`, `refundCode`, `amount`, `reason`, `status`
  - `providerRefundId`, `refundedAt`, `requestedBy`, `note`, `createdAt`
- `WebhookLogResponse`
  - `id`, `paymentId`, `provider`, `orderCode`, `providerTxnId`
  - `signatureValid`, `status`, `processedAt`, `errorMessage`, `createdAt`
- `MomoPaymentConfigRequest`
  - partial update request for MoMo integration settings
  - `enabled`: optional boolean
  - `environment`: optional string
  - `partnerCode`, `accessKey`, `secretKey`: optional plain-text inputs
    - sending a non-null value replaces the stored secret
    - sending blank text clears the stored secret in DB
    - these fields are write-only and are never returned by the API
  - `createUrl`, `redirectUrl`, `ipnUrl`, `requestType`, `lang`: optional strings
  - `connectTimeoutMs`, `readTimeoutMs`: optional integers, must be `> 0` when provided
- `MomoPaymentConfigResponse`
  - `provider`
  - `managedInDatabase`: `true` when a `payment_configs` row exists for `MOMO`
  - `enabled`, `environment`
  - `hasPartnerCode`, `hasAccessKey`, `hasSecretKey`
    - indicate whether an effective secret exists either in DB or env fallback
    - raw secret values are never returned
  - `createUrl`, `redirectUrl`, `ipnUrl`, `requestType`, `lang`
  - `connectTimeoutMs`, `readTimeoutMs`
- `PaypalPaymentConfigRequest`
  - partial update request for PayPal integration settings
  - `enabled`: optional boolean
  - `environment`: optional string
  - `clientId`, `clientSecret`: optional plain-text inputs
    - sending a non-null value replaces the stored secret
    - sending blank text clears the stored secret in DB
    - these fields are write-only and are never returned by the API
  - `baseUrl`, `returnUrl`, `cancelUrl`, `webhookId`, `currency`: optional strings
  - `brandName`, `locale`, `userAction`, `paymentMethodPreference`, `shippingPreference`: optional strings
  - `conversionRateVndToUsd`: optional decimal, must be `> 0` when provided
  - `connectTimeoutMs`, `readTimeoutMs`: optional integers, must be `> 0` when provided
- `PaypalPaymentConfigResponse`
  - `provider`
  - `managedInDatabase`: `true` when a `payment_configs` row exists for `PAYPAL`
  - `enabled`, `environment`
  - `hasClientId`, `hasClientSecret`
    - indicate whether an effective secret exists either in DB or env fallback
    - raw secret values are never returned
  - `baseUrl`, `returnUrl`, `cancelUrl`, `webhookId`, `currency`
  - `brandName`, `locale`, `userAction`, `paymentMethodPreference`, `shippingPreference`
  - `conversionRateVndToUsd`, `conversionRateSource` (`ADMIN_CONFIG` or `ENVIRONMENT_FALLBACK`)
  - `connectTimeoutMs`, `readTimeoutMs`

### GET `/api/v1/admin/payments`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: list payments
- Filters:
  - `method`, `status`, `orderCode`, `dateFrom`, `dateTo`
- Pagination:
  - `page`, `size`, `sort`
  - controller default: `size=20`
- Response:
  - `ApiResponse<PagedResponse<PaymentResponse>>`
- List payload note:
  - list mapping omits `transactions`

### GET `/api/v1/admin/payments/{id}`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: get payment by ID
- Response:
  - `ApiResponse<PaymentResponse>`

### GET `/api/v1/admin/payments/code/{code}`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: get payment by payment code
- Response:
  - `ApiResponse<PaymentResponse>`

### GET `/api/v1/admin/payments/order/{orderId}`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: get payment by order ID
- Response:
  - `ApiResponse<PaymentResponse>`

### POST `/api/v1/admin/payments/order/{orderId}/complete`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: mark COD payment as received
- Response:
  - `ApiResponse<PaymentResponse>`

### GET `/api/v1/admin/payments/{id}/transactions`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: list transaction trail for a payment
- Response:
  - `ApiResponse<List<TransactionResponse>>`

### POST `/api/v1/admin/payments/{id}/refund`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: initiate a full or partial refund for a payment; creates a `PENDING` refund record.
- Request body:
  - `RefundRequest`
- Current HTTP status:
  - `200 OK`
- Response:
  - `ApiResponse<RefundResponse>`

### GET `/api/v1/admin/payments/{id}/refunds`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: list refunds for a payment.
- Response:
  - `ApiResponse<List<RefundResponse>>`

### POST `/api/v1/admin/payments/refunds/{refundCode}/complete`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: mark a pending refund as completed after funds are confirmed transferred. Repeating the operation for an already-completed legacy refund is idempotent. Refunds linked to a Return are rejected by this endpoint.
- Request params:
  - `providerRefundId`: optional string
- Response:
  - `ApiResponse<RefundResponse>`

### GET `/api/v1/admin/payments/{id}/webhook-logs`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: list webhook processing logs for a payment.
- Response:
  - `ApiResponse<List<WebhookLogResponse>>`

### GET `/api/v1/admin/payments/integration/momo`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: get the effective MoMo integration configuration used at runtime
- Runtime behavior:
  - provider runtime resolves config from DB first
  - when DB config or a field inside it is missing, the backend falls back to `app.payment.momo.*`
  - secrets are never returned; UI must rely on `has*` flags
- Response:
  - `ApiResponse<MomoPaymentConfigResponse>`

### PUT `/api/v1/admin/payments/integration/momo`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: create or update MoMo integration configuration stored in `payment_configs`
- Request body:
  - `MomoPaymentConfigRequest`
- Validation/runtime notes:
  - partial update only; omitted fields are left unchanged
  - when `enabled=true`, the backend validates that the effective config is complete after merge with env fallback
  - invalid/blank required effective config yields:
    - `PAYMENT_CONFIG_MISSING` (409/business error path)
  - disabled provider can still be saved with incomplete data
- Response:
  - `ApiResponse<MomoPaymentConfigResponse>`

### GET `/api/v1/admin/payments/integration/paypal`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: get the effective PayPal integration configuration used at runtime
- Runtime behavior:
  - provider runtime resolves config from DB first
  - when DB config or a field inside it is missing, the backend falls back to `app.payment.paypal.*`
  - secrets are never returned; UI must rely on `has*` flags
- Response:
  - `ApiResponse<PaypalPaymentConfigResponse>`

### PUT `/api/v1/admin/payments/integration/paypal`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: create or update PayPal integration configuration stored in `payment_configs`
- Request body:
  - `PaypalPaymentConfigRequest`
- Validation/runtime notes:
  - partial update only; omitted fields are left unchanged
  - when `enabled=true`, the backend validates that the effective config is complete after merge with env fallback
  - invalid/blank required effective config yields:
    - `PAYMENT_CONFIG_MISSING` (409/business error path)
  - disabled provider can still be saved with incomplete data
- Response:
  - `ApiResponse<PaypalPaymentConfigResponse>`
- Conversion note:
  - `conversionRateVndToUsd` is the effective number of VND per USD used for PayPal conversion. `conversionRateSource` identifies whether it came from admin configuration or the environment fallback.

- Customer-flow compatibility note:
  - these endpoints change only the admin configuration surface and the runtime config source
  - customer checkout, payment initiation, redirect, callback, webhook, and capture flows are unchanged at the API-contract level

---

## 9. Shipment

### DTOs

- `ShipmentFilter`
  - `orderId`
  - `orderCode`
  - `carrierId`
  - `carrier`
  - `status`
  - `dateFrom`
  - `dateTo`
- `ShipmentResponse`
  - `id`, `orderId`, `orderCode`, `shipmentCode`
  - `carrierId`, `carrierCode`, `carrierProviderType`
  - `carrier`, `carrierShipmentId`, `trackingNumber`
  - `providerStatus`, `providerTrackingUrl`, `status`
  - `estimatedDeliveryDate`, `deliveredAt`
  - `shippingFee`, `note`
  - `bookingStatus`, `bookingAttemptKey`
  - `estimatedCarrierCost`, `carrierCost`
  - `overrideReasonCode`, `overrideNote`
  - `overrideFromCarrierId`, `overrideToCarrierId`
  - `overrideActor`, `overrideAt`
  - `events`
  - `createdAt`, `updatedAt`
- `ShipmentEventResponse`
  - `id`, `status`, `location`, `description`, `eventTime`
- `CreateShipmentRequest`
  - `orderId`: required
  - `useManualCarrier`: optional, selects internal-only manual fulfillment instead of reusing the checkout carrier
  - `carrierId`: optional
  - `carrier`: optional, max 100
  - resolution order:
    - explicit `carrierId` from request
    - otherwise `carrierId` already stored on the order from customer checkout
    - otherwise explicit free-text `carrier` from request
    - otherwise free-text `carrierName` already stored on the order
  - validation fails only when neither the request nor the order provides a carrier selection
  - when an effective `carrierId` is available, the backend resolves the configured carrier provider and may generate `trackingNumber` / `carrierShipmentId`
  - when only free-text `carrier` is available, manual shipment mode is used
  - `trackingNumber`: optional, max 200
  - `estimatedDeliveryDate`: optional
  - `shippingFee`: optional, decimal >= 0
  - `estimatedCarrierCost`: optional estimate, decimal >= 0; null means not recorded
  - `overrideReasonCode`: required when changing a saved checkout carrier; ADMIN/SUPER_ADMIN only
  - `overrideNote`: optional max 500; required when reason is `OTHER`
  - `note`: optional, max 500
- `UpdateShipmentRequest`
  - partial update version of:
  - `carrierId`, `carrier`, `trackingNumber`, `estimatedDeliveryDate`, `shippingFee`, `note`
  - `estimatedCarrierCost`, `carrierCost`: optional, decimal >= 0; actual cost is recorded only after confirmation
- `UpdateShipmentStatusRequest`
  - `status`: required
  - `location`: optional, max 255
  - `description`: required, max 500
  - `eventTime`: optional
- `CancelProviderShipmentRequest`
  - `reason`: required, max 500

### POST `/api/v1/admin/shipments`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: create shipment for an order
- A provider-backed shipment and its `PENDING` booking attempt are committed before the provider call. Unconfirmed provider outcomes are returned with `bookingStatus=UNKNOWN`; do not submit another shipment for that order.
- Carrier overrides require an active carrier and a controlled reason; the actor and old/new carrier IDs are audited. STAFF may use the checkout snapshot but cannot override it.
- Backward compatibility:
  - legacy manual flow using free-text `carrier` remains supported
  - provider-backed flow is enabled by passing `carrierId`
  - if the order already stores a selected carrier from customer checkout, admin may omit both `carrierId` and `carrier` and let the service reuse the order snapshot
- Request body:
  - `CreateShipmentRequest`
- Current HTTP status:
  - `201 Created`
- Response:
  - `ApiResponse<ShipmentResponse>`

### GET `/api/v1/admin/shipments/{id}`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: get shipment by ID
- Response:
  - `ApiResponse<ShipmentResponse>`

### GET `/api/v1/admin/shipments/order/{orderId}`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: get shipment by order ID
- Response:
  - `ApiResponse<ShipmentResponse>`

### GET `/api/v1/admin/shipments`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: list shipments
- Filters:
  - `orderId`, `orderCode`, `carrierId`, `carrier`, `status`, `dateFrom`, `dateTo`
- Pagination:
  - `page`, `size`, `sort`
  - default: `size=20`, `sort=createdAt,asc`
- Response:
  - `ApiResponse<PagedResponse<ShipmentResponse>>`
- List payload note:
  - list mapping omits `events`

### PATCH `/api/v1/admin/shipments/{id}`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: partial update shipment details
- Request body:
  - `UpdateShipmentRequest`
- Response:
  - `ApiResponse<ShipmentResponse>`

### PATCH `/api/v1/admin/shipments/{id}/status`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: advance shipment status and record event
- Request body:
  - `UpdateShipmentStatusRequest`
- Response:
  - `ApiResponse<ShipmentResponse>`

### POST `/api/v1/admin/shipments/{id}/provider/sync`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: fetch the latest shipment/order state from the configured carrier provider and update the internal shipment timeline idempotently
- Response:
  - `ApiResponse<ShipmentResponse>`

### POST `/api/v1/admin/shipments/{id}/provider/cancel`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: create or return the durable order and shipment cancellation operation. An unknown provider result stays pending reconciliation and repeated requests do not call the provider again.
- Request body:
  - `CancelProviderShipmentRequest`
- Response:
  - `ApiResponse<CancellationOperationResponse>`

### POST `/api/v1/admin/shipments/{id}/booking/reconcile`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: look up an uncertain booking when the provider adapter supports lookup; retry only after confirmed absence and provider idempotency support. Otherwise retain `UNKNOWN` for manual recovery.
- Response: `ApiResponse<ShipmentResponse>`
- No current provider adapter declares lookup or idempotency support, so current AhaMove and Mock unknown outcomes require manual reconciliation.

### AhaMove shipment integration notes

- The current real-provider integration is `AHAMOVE`
- Shipment create flow uses:
  - `POST /v3/accounts/token`
  - `POST /v3/orders`
- AhaMove token auth request body must use provider field names:
  - `mobile`
  - `api_key`
- Do not send `apiKey` to AhaMove auth; `apiKey` is only the internal admin API field name used by this backend when saving carrier secrets.
- Shipment tracking sync uses:
  - `GET /v3/orders/{order_id}`
  - `GET /v3/orders/{order_id}/shared-link`
- Cancellation uses:
  - `DELETE /v3/orders/{order_id}`
  - fallback `DELETE /v3/orders/tracks` when only tracking number is available
- Public webhook endpoint:
  - `POST /api/v1/shipments/webhook/ahamove`
- Internal status mapping:
  - `IDLE`, `ASSIGNING` -> `PENDING`
  - `ACCEPTED` -> `PICKING`
  - `IN_PROCESS` -> `IN_TRANSIT`
  - `COMPLETING` -> `OUT_FOR_DELIVERY`
  - `COMPLETED` -> `DELIVERED`
  - `CANCELLED`, path failure -> `FAILED`
  - `IN_RETURN`, `RETURNED` -> `RETURNED`
- Known integration limitation:
  - AhaMove resolves pickup data from the selected managed warehouse, or typed carrier pickup fields during the compatibility window

---

## 10. Invoice

### DTOs

- `InvoiceFilter`
  - `invoiceCode`
  - `orderCode`
  - `status`
  - `dateFrom`
  - `dateTo`
- `InvoiceResponse`
  - `id`, `invoiceCode`, `status`, `issuedAt`, `dueDate`, `notes`
  - `orderId`, `orderCode`, `paymentMethod`, `paymentStatus`, `paidAt`
  - `customerName`, `customerEmail`, `customerPhone`
  - `billingStreet`, `billingWard`, `billingDistrict`, `billingCity`, `billingPostalCode`
  - `items`
  - `subTotal`, `discountAmount`, `shippingFee`, `totalAmount`, `voucherCode`
  - `createdAt`
- `InvoiceItemResponse`
  - `variantId`, `productName`, `variantName`, `sku`
  - `unitPrice`, `salePrice`, `effectivePrice`
  - `quantity`, `lineTotal`
- `UpdateInvoiceStatusRequest`
  - `status`: required
  - `notes`: optional, max 1000

### POST `/api/v1/admin/invoices/order/{orderId}/generate`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: generate invoice for an order
- Current HTTP status:
  - `201 Created`
- Response:
  - `ApiResponse<InvoiceResponse>`

### GET `/api/v1/admin/invoices/{id}`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: get invoice by ID
- Response:
  - `ApiResponse<InvoiceResponse>`

### GET `/api/v1/admin/invoices/order/{orderId}`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: get invoice by order ID
- Response:
  - `ApiResponse<InvoiceResponse>`

### GET `/api/v1/admin/invoices/code/{invoiceCode}`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: get invoice by invoice code
- Response:
  - `ApiResponse<InvoiceResponse>`

### GET `/api/v1/admin/invoices`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: list invoices
- Filters:
  - `invoiceCode`, `orderCode`, `status`, `dateFrom`, `dateTo`
- Pagination:
  - `page`, `size`, `sort`
  - default: `size=20`, `sort=issuedAt,desc`
- Response:
  - `ApiResponse<PagedResponse<InvoiceResponse>>`
- List payload note:
  - list mapping includes a reduced invoice shape and omits `items`

### PATCH `/api/v1/admin/invoices/{id}/status`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: update invoice status
- Request body:
  - `UpdateInvoiceStatusRequest`
- Response:
  - `ApiResponse<InvoiceResponse>`

---

## 11. User

Manages **system users only** — STAFF, ADMIN, SUPER_ADMIN. CUSTOMER accounts are
created via the public `/auth/register` flow and managed under
`/api/v1/admin/customers` (see section 17). The list, detail, create and update
endpoints all reject CUSTOMER-only accounts:

- `GET /api/v1/admin/users` and `GET /api/v1/admin/users/{id}` exclude users
  whose only role is CUSTOMER (a system-role guard is applied via `UserSpecification`).
- `POST /api/v1/admin/users` and `PATCH /api/v1/admin/users/{id}` reject any
  request whose `roles` set contains `CUSTOMER`.
- `AdminUserFilter.role` only accepts STAFF / ADMIN / SUPER_ADMIN; passing
  `CUSTOMER` returns `BAD_REQUEST`.

### DTOs

- `AdminUserFilter`
  - `keyword`: free-text, matched against `email`, `firstName`, `lastName`, `phoneNumber`
  - `email`: partial, case-insensitive
  - `phoneNumber`: partial match
  - `status`: `UserStatus` (`ACTIVE`, `INACTIVE`, `LOCKED`)
  - `role`: `RoleName`, restricted to `STAFF`, `ADMIN`, `SUPER_ADMIN` — `CUSTOMER` is rejected
  - `isDeleted`: optional — `false` = active only (default), `true` = deleted only
  - `includeDeleted`: optional — `true` returns both active and deleted rows
- `CreateUserRequest`
  - `email`: required, valid email, max 255
  - `password`: required, 8-64 chars, at least one lowercase letter, one uppercase letter, and one digit
  - `firstName`: required, max 100
  - `lastName`: optional, max 100
  - `phoneNumber`: optional, `@PhoneNumber`
  - `roles`: required non-empty set of `RoleName`, restricted to `STAFF`, `ADMIN`, `SUPER_ADMIN`
- `UpdateUserRequest`
  - all fields optional — partial update
  - `firstName`: max 100
  - `lastName`: max 100
  - `phoneNumber`: `@PhoneNumber`; uniqueness enforced server-side
  - `status`: `UserStatus`
  - `roles`: replace assigned roles. Must be non-empty when provided. `CUSTOMER` is rejected.
  - **Not updatable** here: `email`, `password`. Update these via dedicated flows.
- `UserResponse`
  - `id`, `email`, `firstName`, `lastName`, `phoneNumber`
  - `status`, `roles`, `createdAt`
  - never exposes `passwordHash` or token fields

### Access

- All endpoints in this section require `ADMIN` or `SUPER_ADMIN`.
- `STAFF` and `CUSTOMER` are rejected with `403 FORBIDDEN`.

### Pagination & sorting

- Default `page = 0`, `size = 20` (`AppConstants.DEFAULT_PAGE_SIZE`), `sort = createdAt,desc`.
- Standard `page`, `size`, `sort` query params (see [api-common.md](./api-common.md)).

### Safety rules

The following are enforced by `AdminUserService` and return `403 FORBIDDEN`:

- A caller cannot delete or deactivate themselves.
- A caller cannot remove their own `SUPER_ADMIN` or sole `ADMIN` role (would lock them out).
- The last active `SUPER_ADMIN` cannot be deleted, deactivated, locked, or have the
  `SUPER_ADMIN` role removed.

### Soft-delete behaviour

- `DELETE` performs a soft delete (`SoftDeleteEntity`) and forces `status` to `INACTIVE`.
- Deleted users are filtered by Hibernate `@SQLRestriction` and cannot authenticate
  (login lookup uses `findByEmailAndDeletedFalse`). Access tokens still cached client-side
  become unusable on next authenticated request.

### Error codes

| Code | When |
| --- | --- |
| `USER_NOT_FOUND` | id does not exist, user is soft-deleted, or the user is CUSTOMER-only (treated as not-found here) |
| `EMAIL_ALREADY_EXISTS` | create with duplicate email |
| `PHONE_ALREADY_EXISTS` | create or update with duplicate phone |
| `VALIDATION_ERROR` | `roles` provided but empty, or `roles` contains no system role |
| `BAD_REQUEST` | unknown role names supplied, `roles` contains `CUSTOMER`, or `filter.role=CUSTOMER` |
| `FORBIDDEN` | safety rule violation (self-delete, last SUPER_ADMIN, etc.) or insufficient privileges |

### GET `/api/v1/admin/users`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: list system users with filter and pagination
- Query params:
  - `AdminUserFilter` fields (see DTOs)
  - `page`, `size`, `sort`
- Response:
  - `ApiResponse<PagedResponse<UserResponse>>`

### GET `/api/v1/admin/users/{id}`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: get a single system user by id
- Soft-delete behaviour: a soft-deleted user returns `USER_NOT_FOUND`
- Response:
  - `ApiResponse<UserResponse>`

### POST `/api/v1/admin/users`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: create a system user with explicit role assignment
- Request body:
  - `CreateUserRequest`
- Current HTTP status:
  - `201 Created`
- Response:
  - `ApiResponse<UserResponse>`

### PATCH `/api/v1/admin/users/{id}`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: partial update — only provided fields are applied
- Request body:
  - `UpdateUserRequest`
  - A change to status or roles requires a non-blank `reason` of at most 500 characters.
  - Temporary lock uses `status: LOCKED`. Unlock uses `status: ACTIVE`.
- Response:
  - `ApiResponse<UserResponse>`

### DELETE `/api/v1/admin/users/{id}`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: soft-delete and deactivate the user (see soft-delete behaviour above)
- Request body:
  - `{ "reason": "..." }`, with a non-blank reason of at most 500 characters.
- Response:
  - `ApiResponse<Void>` with `data = null`

### Staff roles, GLOBAL permissions, and history

- `GET /api/v1/admin/users/{id}/permissions` returns the permission snapshot, including `roles`, an opaque `version`, and each permission's `allowed`, `source`, `inheritedFrom`, `override`, and `reviewRequired` fields. `GET /api/v1/admin/permissions/me` returns the actor's effective permissions.
- `POST /api/v1/admin/users/{id}/permissions/preview` accepts `{ roles }` and returns `version`, `changes` with `before` and `after` decisions, and `reviewRequired` permission codes. After review, PATCH the user with `{ roles, reason, permissionVersion }`, using the version returned by preview verbatim. `permissionVersion` remains optional for legacy PATCH callers.
- `POST /api/v1/admin/users/{id}/permissions/{code}/override/preview` accepts `{ scope: { type: "GLOBAL", key: "" }, mode, version }` and returns `version`, `before`, and `after` with the effective results, source, and any review flag for the proposed override. Preview makes no changes to the account or its audit history.
- `PUT /api/v1/admin/users/{id}/permissions/{code}/override` accepts the reviewed scope and mode, the version returned by preview, and a reason. `mode` is `ALLOW`, `DENY`, or `INHERIT` (remove the override). The PUT response returns the resulting effective permission snapshot.
- Reasons must contain 1–500 characters after trimming. The server enforces delegation and rejects changes to the actor's own permissions. On `409 CONCURRENT_MODIFICATION`, reload and review a fresh snapshot before retrying. `403 FORBIDDEN` means the server denied the request.
- Read paginated history at `GET /api/v1/admin/audit-logs?entityType=USER&entityId={id}` with effective `audit.read`. Audit `details` can be serialized JSON. Staff role and override events include before/after, reason, and any scope or revoked overrides recorded by the server.

[Backend Staff permissions contract](https://github.com/NguyenVanLoc2002/ecommerce-backend/blob/dev/docs/staff-permissions.md)

---

## 12. Promotion

### DTOs

- `PromotionFilter`
  - `name`
  - `scope`
  - `active`
  - `dateFrom`
  - `dateTo`
  - `isDeleted`, `includeDeleted`
- `PromotionResponse`
  - `id`, `name`, `description`
  - `discountType`, `discountValue`, `maxDiscountAmount`, `minimumOrderAmount`
  - `scope`, `startDate`, `endDate`
  - `active`, `usageLimit`, `usageCount`
  - `rules`
  - `createdAt`, `updatedAt`
- `PromotionRuleResponse`
  - `id`, `ruleType`, `ruleValue`, `description`
- `CreatePromotionRequest`
  - `name`: required, max 200
  - `description`: optional, max 2000
  - `discountType`: required
  - `discountValue`: required, decimal >= 0.01
  - `maxDiscountAmount`: optional, decimal >= 0.01
  - `minimumOrderAmount`: optional, decimal >= 0
  - `scope`: required
  - `startDate`: required
  - `endDate`: required
  - `usageLimit`: optional, min 1
- `UpdatePromotionRequest`
  - partial update version of:
  - `name`, `description`, `discountValue`, `maxDiscountAmount`, `minimumOrderAmount`, `startDate`, `endDate`, `active`, `usageLimit`
- `AddRuleRequest`
  - `ruleType`: required
  - `ruleValue`: required, max 500
  - `description`: optional, max 255

### POST `/api/v1/admin/promotions`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: create promotion
- Request body:
  - `CreatePromotionRequest`
- Current HTTP status:
  - `201 Created`
- Response:
  - `ApiResponse<PromotionResponse>`

### GET `/api/v1/admin/promotions/{id}`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: get promotion by ID
- Soft-delete behavior:
  - a soft-deleted promotion returns `PROMOTION_NOT_FOUND`
- Response:
  - `ApiResponse<PromotionResponse>`

### GET `/api/v1/admin/promotions`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: list promotions
- Soft-delete behavior:
  - soft-deleted promotions are excluded by default
- Filters:
  - `name`, `scope`, `active`, `dateFrom`, `dateTo`, `isDeleted`, `includeDeleted`
- Pagination:
  - `page`, `size`, `sort`
  - default: `size=20`, `sort=createdAt,asc`
- Response:
  - `ApiResponse<PagedResponse<PromotionResponse>>`

### PATCH `/api/v1/admin/promotions/{id}`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: partial update promotion
- Request body:
  - `UpdatePromotionRequest`
- Response:
  - `ApiResponse<PromotionResponse>`

### DELETE `/api/v1/admin/promotions/{id}`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: soft-delete promotion
- Current HTTP status:
  - `204 No Content`
- Response:
  - treat as empty body

### POST `/api/v1/admin/promotions/{id}/rules`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: add rule to promotion
- Request body:
  - `AddRuleRequest`
- Current HTTP status:
  - `201 Created`
- Response:
  - `ApiResponse<PromotionResponse>`

### DELETE `/api/v1/admin/promotions/{id}/rules/{ruleId}`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: remove rule from promotion
- Current HTTP status:
  - `204 No Content`
- Response:
  - treat as empty body

---

## 13. Voucher

### DTOs

- `VoucherFilter`
  - `code`
  - `promotionId`
  - `active`
  - `dateFrom`
  - `dateTo`
  - `isDeleted`, `includeDeleted`
- `VoucherResponse`
  - `id`, `code`, `promotionId`, `promotionName`
  - `discountType`, `discountValue`, `maxDiscountAmount`, `minimumOrderAmount`
  - `usageLimit`, `usageCount`, `usageLimitPerUser`
  - `startDate`, `endDate`, `active`, `createdAt`
- `VoucherUsageResponse`
  - `id`, `voucherId`, `voucherCode`, `customerId`, `orderId`, `discountAmount`, `usedAt`
- `CreateVoucherRequest`
  - `code`: optional, max 100
  - `promotionId`: required
  - `usageLimit`: optional, min 1
  - `usageLimitPerUser`: optional, min 1
  - `startDate`: required
  - `endDate`: required
- `UpdateVoucherRequest`
  - partial update version of:
  - `usageLimit`, `usageLimitPerUser`, `startDate`, `endDate`, `active`

### GET `/api/v1/admin/vouchers/{id}`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: get voucher by ID
- Soft-delete behavior:
  - a soft-deleted voucher returns `VOUCHER_NOT_FOUND`
- Response:
  - `ApiResponse<VoucherResponse>`

### GET `/api/v1/admin/vouchers/code/{code}`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: get voucher by code
- Soft-delete behavior:
  - a soft-deleted voucher returns `VOUCHER_NOT_FOUND`
- Response:
  - `ApiResponse<VoucherResponse>`

### GET `/api/v1/admin/vouchers`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: list vouchers
- Soft-delete behavior:
  - soft-deleted vouchers are excluded by default
- Filters:
  - `code`, `promotionId`, `active`, `dateFrom`, `dateTo`, `isDeleted`, `includeDeleted`
- Pagination:
  - `page`, `size`, `sort`
  - controller default: `size=20`
- Response:
  - `ApiResponse<PagedResponse<VoucherResponse>>`

### GET `/api/v1/admin/vouchers/{id}/usages`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: get voucher usage history
- Soft-delete behavior:
  - a soft-deleted voucher returns `VOUCHER_NOT_FOUND`
- Pagination:
  - `page`, `size`, `sort`
  - controller default: `size=20`
- Response:
  - `ApiResponse<PagedResponse<VoucherUsageResponse>>`

### POST `/api/v1/admin/vouchers`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: create voucher
- Request body:
  - `CreateVoucherRequest`
- Current HTTP status:
  - `200 OK`
- Response:
  - `ApiResponse<VoucherResponse>`

### PATCH `/api/v1/admin/vouchers/{id}`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: partial update voucher
- Request body:
  - `UpdateVoucherRequest`
- Response:
  - `ApiResponse<VoucherResponse>`

### DELETE `/api/v1/admin/vouchers/{id}`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: soft-delete voucher
- Response:
  - `ApiResponse<Void>`

---

## 14. Review

The Admin Review screen uses the following routes. The backend checks `review.read` for reads and `review.write` for moderation.

- `GET /api/v1/admin/permissions/me` returns effective permissions for the current staff session. The screen uses `review.write` to show moderation controls.
- `GET /api/v1/admin/reviews` returns a review page. It accepts `status`, `productId`, `customerId`, `minRating`, `maxRating`, `isDeleted`, `includeDeleted`, `page`, `size`, `sort` and `direction`.
- `GET /api/v1/admin/reviews/{id}` returns the review detail.
- `PATCH /api/v1/admin/reviews/{id}/status` accepts `status` (`APPROVED` or `REJECTED`) and optional `adminNote` (up to 500 characters). A review already processed by the server returns `409 REVIEW_ALREADY_MODERATED`.

The list may include `mediaCount` and a single `mediaPreview`. The detail may include an ordered `media` array. The Admin Web uses those fields for review attachments. `productImageUrl` describes the product. Older responses without media fields continue to render as text reviews.

- `GET /api/v1/admin/reviews/{reviewId}/media/{assetId}?thumbnail=true` returns a thumbnail. Omit the query parameter for the original image.
- `GET /api/v1/admin/reviews/{reviewId}/videos/{assetId}/poster` returns a JPEG when the video metadata includes `posterUrl`. The drawer displays it independently of playback and uses a placeholder when the field is absent.
- `GET /api/v1/admin/reviews/{reviewId}/videos/{assetId}` returns an MP4. The gallery reads one complete MP4 after Play and releases its object URL when the attachment is closed or changed.

The binary routes use the admin bearer session and enforce access to the review and attachment. The list requests image thumbnails for visible rows. The drawer requests up to four image thumbnails or video posters and loads originals on demand. See [review images](https://github.com/NguyenVanLoc2002/ecommerce-backend/blob/dev/docs/review-media-contract.md) and [private video storage](https://github.com/NguyenVanLoc2002/ecommerce-backend/blob/dev/docs/private-asset-storage.md).

The existing legacy review API remains available.

- `GET /api/v1/reviews/pending`
- `GET /api/v1/reviews/{id}`
- `PATCH /api/v1/reviews/{id}/moderate`
- `DELETE /api/v1/reviews/{id}`

---

## 15. Notification

### DTOs

- `BroadcastNotificationRequest`
  - `type`: required
  - `title`: required, max 255
  - `message`: required, max 5000
  - `referenceType`: optional, max 50
  - `referenceId`: optional, max 100
  - `customerIds`: optional list of UUID; empty/null means all customers

### POST `/api/v1/admin/notifications/broadcast`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: broadcast notification to selected or all customers
- Request body:
  - `BroadcastNotificationRequest`
- Current HTTP status:
  - `201 Created`
- Response:
  - `ApiResponse<Map<String, Integer>>`
  - response data shape:
    - `sent`
- Note:
  - `referenceId` is parsed as a UUID string by the service
  - invalid UUID text is accepted by the request DTO but stored as `null`

---

## 16. Audit

### DTOs

- `AuditLogFilter`
  - `entityType`
  - `entityId`
  - `action`
  - `actor`
  - `fromDate`
  - `toDate`
- `AuditLogResponse`
  - `id`, `action`
  - `entityType`, `entityId`
  - `actor`, `ipAddress`, `requestId`
  - `details`
  - `createdAt`

### GET `/api/v1/admin/audit-logs`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: list audit log entries
- Filters:
  - `entityType`, `entityId`, `action`, `actor`, `fromDate`, `toDate`
- Pagination:
  - `page`, `size`, `sort`
  - default: `size=20`, `sort=createdAt,desc`
- Response:
  - `ApiResponse<PagedResponse<AuditLogResponse>>`

### GET `/api/v1/admin/audit-logs/{id}`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: get one audit log entry
- Response:
  - `ApiResponse<AuditLogResponse>`

---

## 17. Customer

Manages **customer profiles only**. The list, detail, update, status and delete
endpoints all query `Customer` joined with the linked `User` — they never
operate on the `users` table directly. System users (STAFF/ADMIN/SUPER_ADMIN)
are managed under `/api/v1/admin/users` (see section 11).

Customer APIs cannot assign STAFF / ADMIN / SUPER_ADMIN roles — role assignment
is intentionally outside the surface of this module.

### DTOs

- `AdminCustomerFilter`
  - `keyword`: free-text, matched against `email`, `firstName`, `lastName`, `phoneNumber` of the linked user
  - `email`: partial, case-insensitive on linked user's email
  - `phoneNumber`: partial match on linked user's phone
  - `status`: `UserStatus` (`ACTIVE`, `INACTIVE`, `LOCKED`) — applied to the linked user
  - `gender`: `Gender` (`MALE`, `FEMALE`, `OTHER`)
  - `minLoyaltyPoints`: optional, inclusive lower bound
  - `maxLoyaltyPoints`: optional, inclusive upper bound
  - `dateFrom`: optional ISO date — inclusive lower bound on `Customer.createdAt`
  - `dateTo`: optional ISO date — inclusive upper bound on `Customer.createdAt`
  - `isDeleted`: optional — `false` = active only (default), `true` = deleted only
  - `includeDeleted`: optional — `true` returns both active and deleted rows
- `AdminCustomerResponse`
  - `id` (customerId), `userId`, `email`
  - `firstName`, `lastName`, `phoneNumber`
  - `status` (from linked user), `gender`, `birthDate`, `avatarUrl`, `loyaltyPoints`
  - Customer list and detail can return a `membership` object with `availablePoints`, `qualifyingPoints`, `tier`, `nextTier`, `pointsToNextTier`, and `progressPercent`. Legacy `loyaltyPoints` and its filters apply to available points.
  - `createdAt`, `updatedAt` (from `Customer`)
  - never exposes the user's `passwordHash`
- `UpdateCustomerRequest` — all fields optional, partial update
  - `firstName`, `lastName`: max 100; applied to `User`
  - `phoneNumber`: `@PhoneNumber`; applied to `User`; uniqueness enforced
  - `gender`, `birthDate`: applied to `Customer`
  - `avatarUrl`: max 500; applied to `Customer`; blank string clears the avatar
  - **Not updatable** here: `email`, `password`, `status`, `roles`. Use `/status` for status, `admin/users` for system roles.
- `UpdateCustomerStatusRequest`
  - `status`: required `UserStatus` — propagated to the linked `User.status`

### Access

- `GET` endpoints: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- `PATCH` and `DELETE`: `ADMIN`, `SUPER_ADMIN`
- All endpoints require `Authorization: Bearer <accessToken>`

### Pagination & sorting

- Default `page = 0`, `size = 20` (`AppConstants.DEFAULT_PAGE_SIZE`), `sort = createdAt,desc` on `Customer.createdAt`.
- Standard `page`, `size`, `sort` query params (see [api-common.md](./api-common.md)).

### Soft-delete behaviour

- `DELETE` is a soft delete only — there is no hard-delete path.
- Both `Customer` and the linked `User` rows are marked deleted, and the user's
  status is forced to `INACTIVE` so the account cannot authenticate.
- Deleted customers are filtered out by Hibernate `@SQLRestriction`. Pass
  `includeDeleted=true` (or `isDeleted=true`) on the list endpoint to surface
  them.
- Historical orders, reviews, payments, invoices, shipments and audit log rows
  remain intact at the database level — they continue to reference the
  customer/user PKs.

### Error codes

| Code | When |
| --- | --- |
| `CUSTOMER_NOT_FOUND` | id does not exist or customer is soft-deleted |
| `USER_NOT_FOUND` | linked user is missing (defensive — should not happen) |
| `PHONE_ALREADY_EXISTS` | update with a phone number that belongs to another active user |
| `VALIDATION_ERROR` | DTO field violation (`@Size`, `@PhoneNumber`, `@NotNull` on status) |
| `BAD_REQUEST` | malformed payload |
| `FORBIDDEN` | insufficient privileges |

### GET `/api/v1/admin/customers`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: list customer profiles with filter and pagination
- Soft-delete behavior:
  - soft-deleted customers are excluded by default
- Filters:
  - `AdminCustomerFilter` fields (see DTOs)
- Pagination:
  - `page`, `size`, `sort`
  - default: `size=20`, `sort=createdAt,desc`
- Response:
  - `ApiResponse<PagedResponse<AdminCustomerResponse>>`

### GET `/api/v1/admin/customers/{id}`

- Access: `STAFF`, `ADMIN`, `SUPER_ADMIN`
- Description: get a single customer profile by id
- Soft-delete behaviour: a soft-deleted customer returns `CUSTOMER_NOT_FOUND`
- Response:
  - `ApiResponse<AdminCustomerResponse>`

### PATCH `/api/v1/admin/customers/{id}`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: partial update of customer profile fields. Updates `User` for
  `firstName` / `lastName` / `phoneNumber`, and `Customer` for `gender` /
  `birthDate` / `avatarUrl`. Roles cannot be changed here.
- Request body:
  - `UpdateCustomerRequest`
- Response:
  - `ApiResponse<AdminCustomerResponse>`

### PATCH `/api/v1/admin/customers/{id}/status`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: change the customer's account status. The status is applied to
  the linked `User.status`; `INACTIVE` and `LOCKED` immediately prevent login.
- Request body:
  - `UpdateCustomerStatusRequest`
- Response:
  - `ApiResponse<AdminCustomerResponse>`

### DELETE `/api/v1/admin/customers/{id}`

- Access: `ADMIN`, `SUPER_ADMIN`
- Description: soft-delete the customer profile and the linked user account
  (see soft-delete behaviour above)
- Response:
  - `ApiResponse<Void>` with `data = null`


## Catalog size guides and product badges

Requires `ADMIN` or `SUPER_ADMIN`. Requests and responses use the existing API envelope. List endpoints use `page` and `size`.

| Method and route under `/api/v1/admin` | Behavior |
| --- | --- |
| `GET /size-guides` | Paged summaries with optional `search` by name |
| `GET /size-guides/{id}` | Guide name, state, version and full content |
| `POST /size-guides`, `PUT /size-guides/{id}` | Create or update a guide. PUT requires current `version` |
| `POST /size-guides/{id}/copy` | Copy content as an inactive guide without assignments |
| `GET /size-guides/{id}/assignments` | Assigned scopes for this guide with IDs and available target names |
| `PUT /size-guides/{id}/assignments` | Assign an active guide or atomically replace the guide in an existing scope |
| `DELETE /size-guides/{id}/assignments/{key}` | Remove the assignment if it still belongs to this guide |
| `GET /product-badges`, `GET /product-badges/{id}` | Paged list or single definition |
| `POST /product-badges`, `PUT /product-badges/{id}` | Save code, label, active state and priority. PUT requires current `version` |
| `GET /product-badges/{id}/products` | Paged assigned products |
| `PUT /product-badges/{id}/products/{productId}`, `DELETE /product-badges/{id}/products/{productId}` | Idempotent assignment and removal |

Size guide payload is `{ name, active, version?, content }`. Content has ordered `columns` and `rows`, `measurement: BODY | GARMENT`, optional `measurementImageUrl` (public HTTPS), and optional `notes`. Column shape is `{ key, label, unit }` with `CM | IN | KG`. Row shape is `{ size, values: { [columnKey]: { min, max? } } }`. Each size has one value per column. Limits are 12 columns and 40 rows. Reversed ranges, duplicate column keys and duplicate size labels fail validation.

Assignment payload is `{ scope, productId?, categoryId?, brandId?, priority }` with `PRODUCT`, `CATEGORY_BRAND`, `BRAND`, `CATEGORY` and `SHOP`. Supply the target IDs for the selected scope. A lower priority wins within a scope when a product has more than one matching category. Reassigning a scope replaces its previous guide. Disabling a guide retains assignments for reactivation and the storefront falls back to the next eligible scope.

A badge uses `{ code, label, active, priority, version? }`. Codes must be unique and use uppercase letters, numbers or underscores. Existing commerce-state codes are reserved. The storefront excludes inactive badges and sorts by priority ascending, then code. Creation and assignment are manual. No default badge is automatically linked to a product.


## VAT configuration (#87)

The /tax-configuration screen uses /api/v1/admin/tax for category schedules, product assignment, history and reading order estimates. Access is enforced by the Backend. The screen reads snapshot amounts and does not calculate order VAT.

Invoice Detail uses /api/v1/admin/tax/invoices/{invoiceId}/preparation, /preparation.csv and /external-record for accounting exports and recording external invoice evidence. These operations require dedicated Backend grants. See the [Backend VAT configuration and snapshot guide](https://github.com/NguyenVanLoc2002/ecommerce-backend/blob/dev/docs/checkout-order-operations.md#vat-configuration-and-snapshots) for tax revisions, snapshot semantics, and rollout.

## Shop free shipping configuration (#34)

`GET /api/v1/admin/shipping/free-shipping-policy` reads the whole-shop policy. `PUT` saves `enabled`, `threshold` (whole VND, nullable only when disabled) and the current `revision`. Both require Admin or Super Admin. A conflict (409) means the policy must be reloaded before saving. Policy starts disabled. The customer eligibility base is merchandise after discounts, excluding shipping. An order detail may include `freeShippingSnapshot` containing the threshold, eligible amount, policy revision and quoted fee at checkout. The `shippingFee` field continues to represent the amount charged to the customer.
