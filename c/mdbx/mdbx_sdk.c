#include <mdbx.h>

LIBMDBX_API int mdbx_cursor_has_txn(const MDBX_cursor *cursor) {
	return mdbx_cursor_txn(cursor) != 0;
}

LIBMDBX_API double mdbx_txn_id_double(const MDBX_txn *txn) {
	return (double)mdbx_txn_id(txn);
}

LIBMDBX_API int mdbx_dbi_sequence_double(MDBX_txn *txn, MDBX_dbi dbi,
	double *result, uint64_t increment
) {
	uint64_t seq = 0;
	int rc = mdbx_dbi_sequence(txn, dbi, &seq, increment);
	*result = (double)seq;
	return rc;
}
